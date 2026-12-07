from pathlib import Path

from fastapi import APIRouter, HTTPException

from ..schemas import UnitMappingUpdate
from ..services import unit_mapping

router = APIRouter(prefix="/api/unit-mapping", tags=["unit-mapping"])


@router.get("")
def get_unit_mapping() -> dict[str, str]:
    return unit_mapping.load_mapping()


@router.put("")
def update_unit_mapping(payload: UnitMappingUpdate) -> dict[str, str]:
    try:
        return unit_mapping.save_mapping(payload.mapping)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error
    except OSError as error:
        raise HTTPException(500, "Không lưu được mapping đơn vị tính") from error
