import io
import sys

from pypdf import PdfReader


def main():
    buffer = sys.stdin.buffer.read()
    if not buffer:
        sys.stdout.write("")
        return
    reader = PdfReader(io.BytesIO(buffer))
    parts = []
    for page in reader.pages:
      text = page.extract_text() or ""
      if text:
        parts.append(text)
    sys.stdout.write("\n\n".join(parts))


if __name__ == "__main__":
    main()
