from datetime import datetime, timezone

from pydantic import BaseModel, ConfigDict, Field, field_serializer, field_validator


class ProfileSetBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    full_name: str = ""
    position: str = ""
    department: str = ""
    document_number: str = ""
    document_date: str = ""
    reference: str = ""


class ProfileSetCreate(ProfileSetBase):
    is_active: bool = False


class ProfileSetUpdate(BaseModel):
    name: str | None = None
    full_name: str | None = None
    position: str | None = None
    department: str | None = None
    document_number: str | None = None
    document_date: str | None = None
    reference: str | None = None
    is_active: bool | None = None


class ProfileSetRead(ProfileSetBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    is_active: bool
    created_at: datetime


class TemplateBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = "Khác"
    content: str = ""


class TemplateCreate(TemplateBase):
    pass


class TemplateUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    content: str | None = None


class TemplateRead(TemplateBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class RequestItem(BaseModel):
    text: str = ""
    image_id: int | None = None


class SubmissionBase(BaseModel):
    title: str = ""
    profile_id: int | None = None
    profile_name: str = ""
    full_name: str = ""
    position: str = ""
    department: str = ""
    document_number: str = ""
    document_date: str = ""
    reference: str = ""
    content: str = ""
    requests: list[RequestItem] = []
    reason: str = ""
    reason_image_id: int | None = None


class SubmissionCreate(SubmissionBase):
    pass


class SubmissionUpdate(SubmissionBase):
    pass


class SubmissionRead(SubmissionBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    docx_path: str | None = None
    created_at: datetime
    updated_at: datetime


class UnitBase(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Tên đơn vị tính không được để trống")
        return name


class UnitCreate(UnitBase):
    pass


class UnitUpdate(UnitBase):
    pass


class UnitRead(UnitBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class UnitMappingUpdate(BaseModel):
    mapping: dict[str, str]


class SampleDataLine(BaseModel):
    label: str = Field(max_length=200)
    value: str = Field(max_length=500)

    @field_validator("label", "value")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        text = value.strip()
        if not text:
            raise ValueError("Tên trường và giá trị không được để trống")
        return text


class SampleDataCardBase(BaseModel):
    name: str = Field(max_length=200)
    lines: list[SampleDataLine] = Field(min_length=1, max_length=50)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Tên mục dữ liệu không được để trống")
        return name


class SampleDataCardCreate(SampleDataCardBase):
    pass


class SampleDataCardUpdate(SampleDataCardBase):
    pass


class SampleDataCardRead(SampleDataCardBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class UploadRead(BaseModel):
    id: int
    url: str
    original_name: str


class StockRow(BaseModel):
    product: str
    image_url: str | None = None
    office: str
    quantity: float


class StockRead(BaseModel):
    rows: list[StockRow]
    sheet_name: str
    source_url: str
    fetched_at: datetime
    product_count: int
    images_ready: bool = False


class BienBanItem(BaseModel):
    product: str
    unit: str
    quantity: str


class BienBanCreate(BaseModel):
    date: str
    items: list[BienBanItem]


class DepartmentCreate(BaseModel):
    name: str = Field(max_length=200)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Tên phòng ban không được để trống")
        return name


class DepartmentUpdate(DepartmentCreate):
    pass


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class DepartmentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    image_count: int = 0
    created_at: datetime
    updated_at: datetime

    @field_serializer("created_at", "updated_at")
    def serialize_times(self, value: datetime) -> datetime:
        return _as_utc(value)


class EvidenceImageRead(BaseModel):
    id: int
    department_id: int
    file_name: str
    file_type: str
    file_size: int
    created_at: datetime
    url: str

    @field_serializer("created_at")
    def serialize_created_at(self, value: datetime) -> datetime:
        return _as_utc(value)
