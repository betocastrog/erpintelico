import re
from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy import func


def generate_folio(db: Session, model_class, prefix: str) -> str:
    year = datetime.now().year
    pattern = f"{prefix}-{year}-%"
    rows = db.query(model_class.folio).filter(model_class.folio.like(pattern)).all()
    max_num = 0
    folio_re = re.compile(rf"^{re.escape(prefix)}-{year}-(\d+)")
    for row in rows:
        m = folio_re.match(row[0])
        if m:
            num = int(m.group(1))
            if num > max_num:
                max_num = num
    return f"{prefix}-{year}-{max_num + 1:04d}"
