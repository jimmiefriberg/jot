//! Column widths and row heights of each sheet in an .xlsx file, which calamine doesn't read.

use std::collections::HashMap;
use std::fs::File;
use std::io::{BufRead, BufReader, Read, Seek};

use quick_xml::events::{BytesStart, Event};
use quick_xml::{Reader, XmlVersion};
use zip::ZipArchive;

/// Excel's default column width (8.43 characters) and row height (15 points), in pixels.
pub const DEFAULT_COLUMN_WIDTH: f64 = 64.0;
pub const DEFAULT_ROW_HEIGHT: f64 = 20.0;

/// The sizes a sheet sets, in pixels. Columns and rows it doesn't mention use the defaults.
pub struct SheetLayout {
    pub default_column_width: f64,
    pub default_row_height: f64,
    column_widths: HashMap<u32, f64>,
    row_heights: HashMap<u32, f64>,
}

impl Default for SheetLayout {
    fn default() -> Self {
        SheetLayout {
            default_column_width: DEFAULT_COLUMN_WIDTH,
            default_row_height: DEFAULT_ROW_HEIGHT,
            column_widths: HashMap::new(),
            row_heights: HashMap::new(),
        }
    }
}

impl SheetLayout {
    pub fn column_width(&self, column: u32) -> f64 {
        self.column_widths.get(&column).copied().unwrap_or(self.default_column_width)
    }

    pub fn row_height(&self, row: u32) -> f64 {
        self.row_heights.get(&row).copied().unwrap_or(self.default_row_height)
    }
}

// Widths are counted in characters of Calibri 11 digits, which are 7 pixels wide, plus 5 pixels of padding.
fn characters_to_pixels(characters: f64) -> f64 {
    (characters * 7.0 + 5.0).round()
}

fn points_to_pixels(points: f64) -> f64 {
    (points * 4.0 / 3.0).round()
}

/// The attributes of an element, keyed by local name ("r:id" becomes "id").
fn attributes(element: &BytesStart) -> HashMap<String, String> {
    element
        .attributes()
        .flatten()
        .filter_map(|attribute| {
            let value = attribute.normalized_value(XmlVersion::Implicit1_0).ok()?.into_owned();
            Some((attribute.key.local_name().into_inner().to_string(), value))
        })
        .collect()
}

/// Calls `on_element` with the local name and attributes of every opening or empty element.
fn for_each_element<R: BufRead>(source: R, mut on_element: impl FnMut(&str, &BytesStart)) -> Result<(), String> {
    let mut reader = Reader::from_reader(source);
    let mut buffer = Vec::new();
    loop {
        match reader.read_event_into(&mut buffer).map_err(|error| error.to_string())? {
            Event::Start(element) | Event::Empty(element) => on_element(element.local_name().into_inner(), &element),
            Event::Eof => return Ok(()),
            _ => {}
        }
        buffer.clear();
    }
}

fn read_zip_entry<'archive, R: Read + Seek>(archive: &'archive mut ZipArchive<R>, name: &str) -> Result<BufReader<zip::read::ZipFile<'archive, R>>, String> {
    archive.by_name(name).map(BufReader::new).map_err(|error| error.to_string())
}

/// Where each sheet's XML lives in the archive, from the workbook and its relationships.
fn sheet_paths<R: Read + Seek>(archive: &mut ZipArchive<R>) -> Result<Vec<(String, String)>, String> {
    let mut sheets = Vec::new();
    for_each_element(read_zip_entry(archive, "xl/workbook.xml")?, |name, element| {
        if name == "sheet" {
            let attributes = attributes(element);
            if let (Some(sheet_name), Some(relationship)) = (attributes.get("name"), attributes.get("id")) {
                sheets.push((sheet_name.clone(), relationship.clone()));
            }
        }
    })?;

    let mut targets = HashMap::new();
    for_each_element(read_zip_entry(archive, "xl/_rels/workbook.xml.rels")?, |name, element| {
        if name == "Relationship" {
            let attributes = attributes(element);
            if let (Some(id), Some(target)) = (attributes.get("Id"), attributes.get("Target")) {
                // Targets are relative to xl/, or absolute from the archive root.
                let path = target.strip_prefix('/').map(str::to_string).unwrap_or_else(|| format!("xl/{target}"));
                targets.insert(id.clone(), path);
            }
        }
    })?;

    Ok(sheets
        .into_iter()
        .filter_map(|(sheet_name, relationship)| Some((sheet_name, targets.get(&relationship)?.clone())))
        .collect())
}

fn parse_number(attributes: &HashMap<String, String>, key: &str) -> Option<f64> {
    attributes.get(key)?.parse().ok()
}

fn read_sheet_layout<R: BufRead>(source: R) -> Result<SheetLayout, String> {
    let mut layout = SheetLayout::default();
    for_each_element(source, |name, element| match name {
        "sheetFormatPr" => {
            let attributes = attributes(element);
            if let Some(width) = parse_number(&attributes, "defaultColWidth") {
                layout.default_column_width = characters_to_pixels(width);
            }
            if let Some(height) = parse_number(&attributes, "defaultRowHeight") {
                layout.default_row_height = points_to_pixels(height);
            }
        }
        "col" => {
            let attributes = attributes(element);
            let (Some(first), Some(last), Some(width)) =
                (parse_number(&attributes, "min"), parse_number(&attributes, "max"), parse_number(&attributes, "width"))
            else {
                return;
            };
            // `min` and `max` count from 1. Formatting a whole row can list every column up to 16,384, so cap it.
            for column in (first as u32).max(1)..=(last as u32).min(first as u32 + 1_000) {
                layout.column_widths.insert(column - 1, characters_to_pixels(width));
            }
        }
        "row" => {
            let attributes = attributes(element);
            if let (Some(row), Some(height)) = (parse_number(&attributes, "r"), parse_number(&attributes, "ht")) {
                if row >= 1.0 {
                    layout.row_heights.insert(row as u32 - 1, points_to_pixels(height));
                }
            }
        }
        _ => {}
    })?;
    Ok(layout)
}

/// The layout of every sheet in an .xlsx file, by sheet name.
pub fn read_sheet_layouts(path: &str) -> Result<HashMap<String, SheetLayout>, String> {
    let file = File::open(path).map_err(|error| error.to_string())?;
    let mut archive = ZipArchive::new(BufReader::new(file)).map_err(|error| error.to_string())?;
    let mut layouts = HashMap::new();
    for (sheet_name, sheet_path) in sheet_paths(&mut archive)? {
        let layout = read_sheet_layout(read_zip_entry(&mut archive, &sheet_path)?)?;
        layouts.insert(sheet_name, layout);
    }
    Ok(layouts)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_sizes_and_defaults_from_sheet_xml() {
        let xml = r#"<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
            <sheetFormatPr defaultRowHeight="18"/>
            <cols><col min="2" max="3" width="20" customWidth="1"/></cols>
            <sheetData><row r="4" ht="30" customHeight="1"><c r="A4"><v>1</v></c></row></sheetData>
        </worksheet>"#;
        let layout = read_sheet_layout(xml.as_bytes()).unwrap();
        assert_eq!(layout.column_width(0), DEFAULT_COLUMN_WIDTH);
        assert_eq!(layout.column_width(1), 145.0);
        assert_eq!(layout.column_width(2), 145.0);
        assert_eq!(layout.row_height(3), 40.0);
        assert_eq!(layout.row_height(0), 24.0);
    }
}
