"""Visible construction vocabulary shared by saved designs and vision output."""
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class GarmentDetails(BaseModel):
    model_config = ConfigDict(extra='forbid')
    length: Literal['mini', 'knee', 'midi', 'maxi', 'floor', 'unknown'] = 'unknown'
    waist: Literal['empire', 'natural', 'dropped', 'none', 'unknown'] = 'unknown'
    bodice: Literal['fitted', 'relaxed', 'wrap', 'smocked', 'unknown'] = 'unknown'
    skirt: Literal['straight', 'a_line', 'gathered', 'pleated', 'tiered', 'wrap', 'unknown'] = 'unknown'
    tiers: int = Field(default=0, ge=0, le=5)
    hem: Literal['plain', 'ruffle', 'high_low', 'asymmetric', 'unknown'] = 'unknown'
    print_scale: Literal['small', 'medium', 'large', 'unknown'] = 'unknown'
    print_layout: Literal['all_over', 'placement', 'border', 'patchwork', 'color_block', 'unknown'] = 'unknown'
    notes: str = Field(default='', max_length=500)
