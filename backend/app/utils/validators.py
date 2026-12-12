"""Indian GST-related validators (GSTIN, pincode, GST state code).

Each validator returns the normalised value or raises ``ValueError`` with a clear
message, so they can be used directly inside Pydantic field validators.
"""

import re

# Official GST state / UT codes (first two digits of a GSTIN).
GST_STATE_CODES: dict[str, str] = {
    "01": "Jammu and Kashmir",
    "02": "Himachal Pradesh",
    "03": "Punjab",
    "04": "Chandigarh",
    "05": "Uttarakhand",
    "06": "Haryana",
    "07": "Delhi",
    "08": "Rajasthan",
    "09": "Uttar Pradesh",
    "10": "Bihar",
    "11": "Sikkim",
    "12": "Arunachal Pradesh",
    "13": "Nagaland",
    "14": "Manipur",
    "15": "Mizoram",
    "16": "Tripura",
    "17": "Meghalaya",
    "18": "Assam",
    "19": "West Bengal",
    "20": "Jharkhand",
    "21": "Odisha",
    "22": "Chhattisgarh",
    "23": "Madhya Pradesh",
    "24": "Gujarat",
    "25": "Daman and Diu",
    "26": "Dadra and Nagar Haveli and Daman and Diu",
    "27": "Maharashtra",
    "28": "Andhra Pradesh (Old)",
    "29": "Karnataka",
    "30": "Goa",
    "31": "Lakshadweep",
    "32": "Kerala",
    "33": "Tamil Nadu",
    "34": "Puducherry",
    "35": "Andaman and Nicobar Islands",
    "36": "Telangana",
    "37": "Andhra Pradesh",
    "38": "Ladakh",
    "97": "Other Territory",
}

GSTIN_REGEX = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")
PINCODE_REGEX = re.compile(r"^[1-9][0-9]{5}$")


def validate_state_code(v: str) -> str:
    """
    Validate a 2-digit GST state code.

    Args:
        v: State code, e.g. "29"

    Returns:
        The stripped state code

    Raises:
        ValueError: If the code is not in the GST state code list
    """
    code = v.strip()
    if code not in GST_STATE_CODES:
        raise ValueError(
            f"Invalid GST state code '{code}'; must be a valid 2-digit GST state code"
        )
    return code


def validate_gstin(v: str) -> str:
    """
    Validate and normalise a GSTIN.

    Args:
        v: GSTIN, any case

    Returns:
        Upper-cased, stripped GSTIN

    Raises:
        ValueError: If the format is invalid or the state prefix is unknown
    """
    gstin = v.strip().upper()
    if not GSTIN_REGEX.match(gstin):
        raise ValueError(
            "Invalid GSTIN format; expected 15 characters like 29ABCDE1234F1Z5"
        )
    if gstin[:2] not in GST_STATE_CODES:
        raise ValueError(f"Invalid GSTIN: '{gstin[:2]}' is not a valid GST state code")
    return gstin


def validate_pincode(v: str) -> str:
    """
    Validate an Indian 6-digit pincode.

    Args:
        v: Pincode

    Returns:
        The stripped pincode

    Raises:
        ValueError: If it is not 6 digits or starts with 0
    """
    pincode = v.strip()
    if not PINCODE_REGEX.match(pincode):
        raise ValueError("Invalid pincode; must be 6 digits and not start with 0")
    return pincode
