from pathlib import Path

from pypdf import PdfReader


def extract_pdf_pages(path: Path) -> list[str]:
    try:
        reader = PdfReader(str(path), strict=False)
        if reader.is_encrypted:
            raise ValueError("The PDF is encrypted and cannot be read.")
        pages = [(page.extract_text() or "").strip() for page in reader.pages]
    except Exception as exc:
        raise ValueError(f"Could not read {path.name}: {exc}") from exc
    if not pages or not any(pages):
        raise ValueError(f"{path.name} has no extractable text. Scanned PDFs need OCR before use.")
    return pages


def extract_document_pages(path: Path) -> list[str]:
    if path.suffix.lower() == ".pdf":
        return extract_pdf_pages(path)
    content = path.read_text(encoding="utf-8").strip()
    if not content:
        raise ValueError(f"{path.name} is empty.")
    return [content]
