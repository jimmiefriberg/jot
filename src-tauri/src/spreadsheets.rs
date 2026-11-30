use std::collections::HashMap;

use calamine::{open_workbook_auto, Color, Data, Dimensions, ExcelDateTime, HorizontalAlignment, Range, Reader, Sheets, Style, StyleRange, VerticalAlignment};
use serde::Serialize;
use ssfmt::FormatOptions;

use crate::spreadsheet_layout::{read_sheet_layouts, SheetLayout};

/// One sheet of a workbook: every cell as the text it shows, and how it looks.
#[derive(Serialize)]
pub struct Sheet {
    name: String,
    rows: Vec<Vec<String>>,
    formatting: SheetFormatting,
}

/// How a sheet looks. Only .xlsx-style files carry styles and merged cells; other workbooks get Excel's defaults.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SheetFormatting {
    /// The distinct cell styles. Index 0 is the plain style.
    styles: Vec<CellStyle>,
    /// For each row, the style index of each cell. Plain cells at the end of a row are left out.
    style_ids: Vec<Vec<u32>>,
    merges: Vec<Merge>,
    /// In pixels, one per column and row.
    column_widths: Vec<f64>,
    row_heights: Vec<f64>,
}

/// The parts of an Excel cell style that the table draws. Colours are CSS hex colours.
#[derive(Serialize, Default, Clone, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct CellStyle {
    is_bold: bool,
    is_italic: bool,
    is_underlined: bool,
    is_struck_through: bool,
    wraps_text: bool,
    color: Option<String>,
    background: Option<String>,
    horizontal_align: Option<&'static str>,
    vertical_align: Option<&'static str>,
}

/// A block of merged cells, inclusive and zero-indexed.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Merge {
    first_row: u32,
    first_column: u32,
    last_row: u32,
    last_column: u32,
}

impl From<Dimensions> for Merge {
    fn from(dimensions: Dimensions) -> Self {
        Merge {
            first_row: dimensions.start.0,
            first_column: dimensions.start.1,
            last_row: dimensions.end.0,
            last_column: dimensions.end.1,
        }
    }
}

/// Hands out one index per distinct style, so each style is sent once.
struct StylePalette {
    styles: Vec<CellStyle>,
    ids: HashMap<CellStyle, u32>,
}

impl StylePalette {
    fn new() -> Self {
        let plain = CellStyle::default();
        StylePalette { styles: vec![plain.clone()], ids: HashMap::from([(plain, 0)]) }
    }

    fn id(&mut self, style: CellStyle) -> u32 {
        if let Some(id) = self.ids.get(&style) {
            return *id;
        }
        let id = self.styles.len() as u32;
        self.styles.push(style.clone());
        self.ids.insert(style, id);
        id
    }
}

fn format_date_time(date_time: &ExcelDateTime) -> String {
    let (year, month, day, hour, minute, second, _) = date_time.to_ymd_hms_milli();
    let time = format!("{hour:02}:{minute:02}:{second:02}");
    // Durations and times of day have no date part.
    if date_time.is_duration() || date_time.as_f64() < 1.0 {
        return time;
    }
    let date = format!("{year:04}-{month:02}-{day:02}");
    if (hour, minute, second) == (0, 0, 0) {
        date
    } else {
        format!("{date} {time}")
    }
}

fn format_cell(cell: &Data) -> String {
    match cell {
        Data::DateTime(date_time) => format_date_time(date_time),
        Data::Bool(value) => if *value { "TRUE" } else { "FALSE" }.to_string(),
        other => other.to_string(),
    }
}

/// The number format code of a style, like "#,##0.00" or "d mmm yyyy".
fn number_format_code(style: &Style) -> Option<&str> {
    let number_format = style.number_format.as_ref()?;
    if !number_format.format_code.is_empty() {
        return Some(&number_format.format_code);
    }
    ssfmt::format_code_from_id(number_format.format_id?)
}

/// A cell as Excel shows it: numbers and dates through their number format, everything else as is.
// shortcut: dates use the 1900 date system; workbooks saved with the 1904 system (old Mac Excel) show dates 4 years early.
fn format_value(cell: &Data, number_format: Option<&str>) -> String {
    let value = match cell {
        Data::Float(value) => *value,
        Data::Int(value) => *value as f64,
        Data::DateTime(date_time) if number_format.is_some() => date_time.as_f64(),
        _ => return format_cell(cell),
    };
    let code = number_format.unwrap_or("General");
    ssfmt::format(value, code, &FormatOptions::default()).unwrap_or_else(|_| format_cell(cell))
}

fn hex(color: Color) -> String {
    format!("#{:02x}{:02x}{:02x}", color.red, color.green, color.blue)
}

fn horizontal_align(alignment: HorizontalAlignment, cell: &Data) -> Option<&'static str> {
    match alignment {
        HorizontalAlignment::Left => Some("left"),
        HorizontalAlignment::Center | HorizontalAlignment::CenterContinuous => Some("center"),
        HorizontalAlignment::Right => Some("right"),
        HorizontalAlignment::Justify | HorizontalAlignment::Distributed => Some("justify"),
        // "General": Excel puts numbers and dates on the right, and TRUE/FALSE and errors in the middle.
        _ => match cell {
            Data::Float(_) | Data::Int(_) | Data::DateTime(_) | Data::DateTimeIso(_) | Data::DurationIso(_) => Some("right"),
            Data::Bool(_) | Data::Error(_) => Some("center"),
            _ => None,
        },
    }
}

fn vertical_align(alignment: VerticalAlignment) -> Option<&'static str> {
    match alignment {
        VerticalAlignment::Top => Some("top"),
        VerticalAlignment::Center => Some("middle"),
        // Bottom, Excel's default, is the table's default too.
        _ => None,
    }
}

fn cell_style(style: Option<&Style>, cell: &Data) -> CellStyle {
    let font = style.and_then(|style| style.font.as_ref());
    let alignment = style.and_then(|style| style.alignment.as_ref());
    // A white fill is how sheets hide gridlines; it reads as no fill, so dark themes stay dark.
    let background = style
        .and_then(|style| style.fill.as_ref())
        .filter(|fill| fill.is_visible())
        .and_then(|fill| fill.get_color())
        .filter(|color| !color.is_white());
    let font_color = font.and_then(|font| font.color);
    // Plain black or white text follows the theme, unless it sits on a fill, where it must keep contrast.
    let color = match (font_color, background) {
        (Some(color), None) if color.is_black() || color.is_white() => None,
        (None, Some(_)) => Some("#000000".to_string()),
        (color, _) => color.map(hex),
    };
    CellStyle {
        is_bold: font.is_some_and(|font| font.is_bold()),
        is_italic: font.is_some_and(|font| font.is_italic()),
        is_underlined: font.is_some_and(|font| font.has_underline()),
        is_struck_through: font.is_some_and(|font| font.has_strikethrough()),
        wraps_text: alignment.is_some_and(|alignment| alignment.wrap_text),
        color,
        background: background.map(hex),
        horizontal_align: horizontal_align(alignment.map(|alignment| alignment.horizontal).unwrap_or_default(), cell),
        vertical_align: alignment.and_then(|alignment| vertical_align(alignment.vertical)),
    }
}

fn read_sheet(name: String, range: &Range<Data>, styles: Option<&StyleRange>, merges: Vec<Dimensions>, layout: &SheetLayout) -> Sheet {
    // The range starts at the first used cell; pad it so rows and columns line up with Excel's numbering.
    let (first_row, first_column) = range.start().unwrap_or((0, 0));
    let mut palette = StylePalette::new();
    let mut rows = vec![Vec::new(); first_row as usize];
    let mut style_ids = vec![Vec::new(); first_row as usize];

    for (row_offset, row) in range.rows().enumerate() {
        let row_index = first_row + row_offset as u32;
        let mut cells = vec![String::new(); first_column as usize];
        let mut row_style_ids = vec![0; first_column as usize];
        for (column_offset, cell) in row.iter().enumerate() {
            let style = styles.and_then(|styles| styles.get((row_index, first_column + column_offset as u32)));
            cells.push(format_value(cell, style.and_then(number_format_code)));
            row_style_ids.push(palette.id(cell_style(style, cell)));
        }
        while row_style_ids.last() == Some(&0) {
            row_style_ids.pop();
        }
        rows.push(cells);
        style_ids.push(row_style_ids);
    }

    let column_count = rows.iter().map(Vec::len).max().unwrap_or(0) as u32;
    let formatting = SheetFormatting {
        styles: palette.styles,
        style_ids,
        merges: merges.into_iter().map(Merge::from).collect(),
        column_widths: (0..column_count).map(|column| layout.column_width(column)).collect(),
        row_heights: (0..rows.len() as u32).map(|row| layout.row_height(row)).collect(),
    };
    Sheet { name, rows, formatting }
}

/// Reads every sheet of an .xlsx, .xlsm, .xlsb, .xls or .ods file. Formulas show their last calculated value.
#[tauri::command]
pub fn read_spreadsheet(path: String) -> Result<Vec<Sheet>, String> {
    let mut workbook = open_workbook_auto(&path).map_err(|error| error.to_string())?;
    // Formatting is a bonus: if it can't be read, the values still show.
    let mut layouts = match workbook {
        Sheets::Xlsx(_) => read_sheet_layouts(&path).unwrap_or_default(),
        _ => HashMap::new(),
    };
    let mut sheets = Vec::new();
    for name in workbook.sheet_names() {
        let range = workbook.worksheet_range(&name).map_err(|error| error.to_string())?;
        let (styles, merges) = match &mut workbook {
            Sheets::Xlsx(xlsx) => (xlsx.worksheet_style(&name).ok(), xlsx.merge_cells_by_sheet_name(&name).unwrap_or_default()),
            _ => (None, Vec::new()),
        };
        let layout = layouts.remove(&name).unwrap_or_default();
        sheets.push(read_sheet(name, &range, styles.as_ref(), merges, &layout));
    }
    Ok(sheets)
}

#[cfg(test)]
mod tests {
    use super::*;
    use calamine::ExcelDateTimeType;

    fn date_time(value: f64) -> Data {
        Data::DateTime(ExcelDateTime::new(value, ExcelDateTimeType::DateTime, false))
    }

    #[test]
    fn formats_cells_as_excel_shows_them() {
        assert_eq!(format_cell(&Data::Float(1.5)), "1.5");
        assert_eq!(format_cell(&Data::Float(3.0)), "3");
        assert_eq!(format_cell(&Data::Bool(true)), "TRUE");
        assert_eq!(format_cell(&Data::Empty), "");
        assert_eq!(format_cell(&date_time(45658.0)), "2025-01-01");
        assert_eq!(format_cell(&date_time(45658.5)), "2025-01-01 12:00:00");
        assert_eq!(format_cell(&date_time(0.25)), "06:00:00");
    }

    fn read_example() -> Vec<Sheet> {
        read_spreadsheet(concat!(env!("CARGO_MANIFEST_DIR"), "/../examples/budget.xlsx").into()).unwrap()
    }

    fn style_of<'a>(sheet: &'a Sheet, row: usize, column: usize) -> &'a CellStyle {
        let id = sheet.formatting.style_ids[row].get(column).copied().unwrap_or(0);
        &sheet.formatting.styles[id as usize]
    }

    #[test]
    fn reads_every_sheet_lined_up_with_excel_numbering() {
        let sheets = read_example();
        assert_eq!(sheets.iter().map(|sheet| sheet.name.as_str()).collect::<Vec<_>>(), ["Budget", "Notes"]);
        let notes = &sheets[1].rows;
        assert_eq!(notes[1][1], "This sheet starts at B2");
        assert_eq!(notes[2][1], "9:30:00");
        assert_eq!(notes[3][2], "2026-11-30 14:15:00");
    }

    #[test]
    fn applies_number_formats() {
        let budget = &read_example()[0];
        assert_eq!(budget.rows[2], ["Jan 2026", "4,200.00 kr", "3,100.50 kr", "1,099.50 kr", "TRUE"]);
        assert_eq!(budget.rows[4][3], "-170.25 kr");
        assert_eq!(budget.rows[6][1], "18.3%");
    }

    #[test]
    fn reads_styles_merges_and_sizes() {
        let budget = &read_example()[0];
        let header = style_of(budget, 1, 0);
        assert!(header.is_bold);
        assert_eq!(header.background.as_deref(), Some("#1f4e78"));
        assert_eq!(header.color.as_deref(), Some("#ffffff"));

        let over_budget = style_of(budget, 4, 3);
        assert!(over_budget.is_italic);
        assert_eq!(over_budget.color.as_deref(), Some("#c00000"));
        assert_eq!(over_budget.horizontal_align, Some("right"));

        // Dark text on a light fill keeps its contrast in dark themes.
        assert_eq!(style_of(budget, 8, 1).color.as_deref(), Some("#000000"));
        assert!(style_of(budget, 8, 0).is_struck_through && style_of(budget, 8, 0).is_underlined);
        assert!(style_of(budget, 7, 1).wraps_text);
        assert_eq!(style_of(budget, 0, 0).horizontal_align, Some("center"));

        let merges: Vec<_> = budget.formatting.merges.iter().map(|merge| (merge.first_row, merge.first_column, merge.last_row, merge.last_column)).collect();
        assert!(merges.contains(&(0, 0, 0, 4)) && merges.contains(&(7, 1, 7, 4)));

        assert_eq!(budget.formatting.column_widths[0], 117.0);
        assert_eq!(budget.formatting.column_widths[4], 64.0);
        assert_eq!(budget.formatting.row_heights[0], 40.0);
        assert_eq!(budget.formatting.row_heights[1], 20.0);
    }

    #[test]
    fn reports_files_it_cannot_read() {
        assert!(read_spreadsheet("/nonexistent/book.xlsx".into()).is_err());
    }
}
