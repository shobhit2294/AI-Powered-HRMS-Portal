from io import BytesIO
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
    return extract_uploaded_document(path.name, path.read_bytes())


def extract_uploaded_document(filename: str, content: bytes) -> list[str]:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        try:
            reader = PdfReader(BytesIO(content), strict=False)
            if reader.is_encrypted:
                raise ValueError("The PDF is encrypted and cannot be read.")
            pages = [(page.extract_text() or "").strip() for page in reader.pages]
        except Exception as exc:
            raise ValueError(f"Could not read {filename}: {exc}") from exc
        if not pages or not any(pages):
            raise ValueError(f"{filename} has no extractable text. Scanned PDFs need OCR before use.")
        return pages

    if suffix not in {".txt", ".md", ".markdown"}:
        raise ValueError(f"{filename} must be a PDF, TXT, or Markdown file.")
    try:
        text = content.decode("utf-8-sig").strip()
    except UnicodeDecodeError as exc:
        raise ValueError(f"{filename} must be a UTF-8 text file.") from exc
    if not text:
        raise ValueError(f"{filename} is empty.")
    return [text]
