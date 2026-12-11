from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import SampleDataCard
from ..schemas import SampleDataCardCreate, SampleDataCardRead, SampleDataCardUpdate

router = APIRouter(prefix="/api/sample-data", tags=["sample-data"])


# Nhận cả HEAD để các dịch vụ uptime monitor (ping HEAD) không bị 405.
@router.api_route("", methods=["GET", "HEAD"], response_model=list[SampleDataCardRead])
def list_cards(db: Session = Depends(get_db)):
    return db.scalars(select(SampleDataCard).order_by(SampleDataCard.id)).all()


@router.post("", response_model=SampleDataCardRead, status_code=201)
def create_card(payload: SampleDataCardCreate, db: Session = Depends(get_db)):
    card = SampleDataCard(
        name=payload.name,
        lines=[line.model_dump() for line in payload.lines],
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return card


@router.put("/{card_id}", response_model=SampleDataCardRead)
def update_card(
    card_id: int, payload: SampleDataCardUpdate, db: Session = Depends(get_db)
):
    card = db.get(SampleDataCard, card_id)
    if card is None:
        raise HTTPException(404, "Không tìm thấy dữ liệu mẫu")
    card.name = payload.name
    card.lines = [line.model_dump() for line in payload.lines]
    db.commit()
    db.refresh(card)
    return card


@router.delete("/{card_id}", status_code=204)
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.get(SampleDataCard, card_id)
    if card is None:
        raise HTTPException(404, "Không tìm thấy dữ liệu mẫu")
    db.delete(card)
    db.commit()
