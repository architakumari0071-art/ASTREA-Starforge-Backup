from __future__ import annotations
import os
import time
import httpx
from typing import List, Dict, Optional, Tuple
from .config import CELESTRAK_BASE_URL, CELESTRAK_CACHE_TTL_HOURS, USER_AGENT
from ..db.database import get_db

# Hard-coded seed TLEs for historical baseline and offline resilience
HISTORICAL_SEEDS = {
    "cosmos-1408": {
        "name": "COSMOS 1408",
        "year": 2021,
        "norad_id": 13552,
        "intl_designator": "1982-092A",
        "event_type": "asat_kinetic",
        "epoch_utc": "2021-11-15T02:50:00Z",
        "altitude_km": 485.0,
        "inclination_deg": 82.57,
        "mass_kg": 1750.0,
        "default_fragments": 1500,
        "is_historical": True,
        "is_custom": False,
        "line1": "1 13552U 82092A   21319.26189950  .00000411  00000-0  18239-4 0  9997",
        "line2": "2 13552  82.5694 191.1398 0039757 325.7516  34.1953 15.30825310168393",
        "description": "Russian Tselina-D ELINT satellite destroyed in an ASAT missile test on Nov 15, 2021."
    },
    "fengyun-1c": {
        "name": "FENGYUN 1C",
        "year": 2007,
        "norad_id": 25730,
        "intl_designator": "1999-025A",
        "event_type": "asat_kinetic",
        "epoch_utc": "2007-01-11T22:28:00Z",
        "altitude_km": 865.0,
        "inclination_deg": 98.62,
        "mass_kg": 958.0,
        "default_fragments": 2200,
        "is_historical": True,
        "is_custom": False,
        "line1": "1 25730U 99025A   07010.91689815  .00000095  00000-0  34416-4 0  7827",
        "line2": "2 25730  98.6186 114.7352 0015509 253.2524 106.6780 14.10398603395984",
        "description": "Chinese meteorological satellite destroyed in a kinetic ASAT test on Jan 11, 2007."
    },
    "test-upper-stage-explosion": {
        "name": "TEST UPPER STAGE EXPLOSION",
        "year": 2024,
        "norad_id": 40000,
        "intl_designator": "2024-TEST-01",
        "event_type": "explosion",
        "epoch_utc": "2024-05-01T12:00:00Z",
        "altitude_km": 520.0,
        "inclination_deg": 55.0,
        "mass_kg": 1500.0,
        "default_fragments": 250,
        "is_historical": False,
        "is_custom": True,
        "line1": "1 40000U 24001A   24122.50000000  .00000100  00000-0  10000-4 0  9999",
        "line2": "2 40000  55.0000  45.0000 0010000  90.0000 270.0000 15.0000000000001",
        "description": "Synthetic upper stage passivation failure and pressure vessel deflagration in low Earth orbit."
    },
    "iridium-cosmos-2009": {
        "name": "IRIDIUM 33 // COSMOS 2251 COLLISION",
        "year": 2009,
        "norad_id": 22675,
        "intl_designator": "1993-036A",
        "event_type": "collision",
        "epoch_utc": "2009-02-10T16:56:00Z",
        "altitude_km": 789.0,
        "inclination_deg": 86.40,
        "mass_kg": 900.0,
        "default_fragments": 2000,
        "is_historical": True,
        "is_custom": False,
        "line1": "1 22675U 93036A   09041.65000000  .00000080  00000-0  20000-4 0  9991",
        "line2": "2 22675  86.4000 120.5000 0015000  95.0000 265.0000 14.30000000123456",
        "description": "First catastrophic hypervelocity collision between intact operational and defunct satellites in LEO."
    },
    "resurs-p1-breakup-2024": {
        "name": "RESURS-P1 FRAGMENTATION EVENT",
        "year": 2024,
        "norad_id": 39186,
        "intl_designator": "2013-030A",
        "event_type": "explosion",
        "epoch_utc": "2024-06-26T16:05:00Z",
        "altitude_km": 355.0,
        "inclination_deg": 97.30,
        "mass_kg": 6500.0,
        "default_fragments": 300,
        "is_historical": False,
        "is_custom": True,
        "line1": "1 39186U 13030A   24178.60000000  .00002150  00000-0  10500-3 0  9992",
        "line2": "2 39186  97.3000 215.4000 0012000 110.0000 250.0000 15.70000000678901",
        "description": "Debris release from decommissioned Russian optical reconnaissance satellite near ISS orbital shell."
    },
    "cz-6a-upper-stage-2024": {
        "name": "LONG MARCH 6A UPPER STAGE DEFLAGRATION",
        "year": 2024,
        "norad_id": 60384,
        "intl_designator": "2024-140B",
        "event_type": "explosion",
        "epoch_utc": "2024-08-06T14:45:00Z",
        "altitude_km": 810.0,
        "inclination_deg": 89.20,
        "mass_kg": 2800.0,
        "default_fragments": 700,
        "is_historical": False,
        "is_custom": True,
        "line1": "1 60384U 24140B   24219.60000000  .00000120  00000-0  35000-4 0  9993",
        "line2": "2 60384  89.2000 340.1000 0021000  85.0000 275.0000 14.25000000123456",
        "description": "Passivation failure and energetic explosion of Long March 6A rocket body in polar sun-synchronous orbit."
    },
    "microsat-r-shakti-2019": {
        "name": "MISSION SHAKTI (MICROSAT-R ASAT)",
        "year": 2019,
        "norad_id": 44001,
        "intl_designator": "2019-006A",
        "event_type": "asat_kinetic",
        "epoch_utc": "2019-03-27T05:40:00Z",
        "altitude_km": 283.0,
        "inclination_deg": 96.60,
        "mass_kg": 740.0,
        "default_fragments": 400,
        "is_historical": True,
        "is_custom": False,
        "line1": "1 44001U 19006A   19086.20000000  .00015000  00000-0  50000-3 0  9994",
        "line2": "2 44001  96.6000  80.2000 0045000  45.0000 315.0000 15.95000000112233",
        "description": "Direct-ascent anti-satellite kinetic kill intercept of Microsat-R target vehicle."
    },
    "usa-193-burnt-frost-2008": {
        "name": "USA-193 (OPERATION BURNT FROST)",
        "year": 2008,
        "norad_id": 29651,
        "intl_designator": "2006-057A",
        "event_type": "asat_kinetic",
        "epoch_utc": "2008-02-21T03:26:00Z",
        "altitude_km": 247.0,
        "inclination_deg": 58.50,
        "mass_kg": 2300.0,
        "default_fragments": 350,
        "is_historical": True,
        "is_custom": False,
        "line1": "1 29651U 06057A   08052.10000000  .00050000  00000-0  12000-2 0  9995",
        "line2": "2 29651  58.5000 150.3000 0038000 120.0000 240.0000 16.10000000223344",
        "description": "Aegis ballistic missile defense intercept of malfunctioning satellite with hazardous propellant tank."
    },
    "sl-12-aux-motor-2020": {
        "name": "SL-12 PROTON SOZ MOTOR EXPLOSION",
        "year": 2020,
        "norad_id": 32398,
        "intl_designator": "2007-065C",
        "event_type": "explosion",
        "epoch_utc": "2020-05-08T03:02:00Z",
        "altitude_km": 420.0,
        "inclination_deg": 64.90,
        "mass_kg": 55.0,
        "default_fragments": 180,
        "is_historical": False,
        "is_custom": True,
        "line1": "1 32398U 07065C   20129.10000000  .00001200  00000-0  45000-4 0  9996",
        "line2": "2 32398  64.9000 190.4000 0019000  75.0000 285.0000 15.45000000334455",
        "description": "Auxiliary ullage SOZ motor spontaneous rupture dispersing fragment cloud across LEO orbits."
    }
}

ACTIVE_SATELLITES_SEED = [
    {
        "name": "ISS (ZARYA)",
        "norad_id": 25544,
        "intl_designator": "1998-067A",
        "orbit_type": "LEO",
        "line1": "1 25544U 98067A   21320.12345678  .00001234  00000-0  23456-4 0  9991",
        "line2": "2 25544  51.6432 120.4567 0003456 123.4567 236.5432 15.49876543298765"
    },
    {
        "name": "STARLINK-1007",
        "norad_id": 44713,
        "intl_designator": "2019-074A",
        "orbit_type": "LEO",
        "line1": "1 44713U 19074A   21319.50000000  .00000850  00000-0  35000-4 0  9992",
        "line2": "2 44713  53.0540 210.1234 0001500  85.1234 275.0000 15.06400000112345"
    },
    {
        "name": "STARLINK-1130",
        "norad_id": 44922,
        "intl_designator": "2020-001A",
        "orbit_type": "LEO",
        "line1": "1 44922U 20001A   21319.50000000  .00000890  00000-0  36000-4 0  9993",
        "line2": "2 44922  53.0530 195.4321 0001600  92.4321 267.6543 15.06450000109876"
    },
    {
        "name": "ONEWEB-0012",
        "norad_id": 44057,
        "intl_designator": "2019-010A",
        "orbit_type": "LEO",
        "line1": "1 44057U 19010A   21319.40000000  .00000050  00000-0  10000-4 0  9994",
        "line2": "2 44057  87.9000  45.1234 0012000 110.1234 250.0000 13.10000000134567"
    },
    {
        "name": "SENTINEL-1A",
        "norad_id": 39634,
        "intl_designator": "2014-016A",
        "orbit_type": "SSO",
        "line1": "1 39634U 14016A   21319.45000000  .00000020  00000-0  15000-4 0  9995",
        "line2": "2 39634  98.1800 180.5000 0001400  75.5000 284.6000 14.59000000401234"
    },
    {
        "name": "LANDSAT 8",
        "norad_id": 39084,
        "intl_designator": "2013-008A",
        "orbit_type": "SSO",
        "line1": "1 39084U 13008A   21319.50000000  .00000030  00000-0  20000-4 0  9996",
        "line2": "2 39084  98.2000 150.2500 0001200  80.2000 280.0000 14.57000000465432"
    },
    {
        "name": "TERRA",
        "norad_id": 25994,
        "intl_designator": "1999-068A",
        "orbit_type": "SSO",
        "line1": "1 25994U 99068A   21319.52000000  .00000035  00000-0  22000-4 0  9997",
        "line2": "2 25994  98.2100 145.1000 0001300  82.1000 278.0000 14.58000000165432"
    },
    {
        "name": "PLANETSCOPE-2401",
        "norad_id": 48900,
        "intl_designator": "2021-055A",
        "orbit_type": "SSO",
        "line1": "1 48900U 21055A   21319.48000000  .00000450  00000-0  25000-4 0  9998",
        "line2": "2 48900  97.5000 215.3000 0010000  95.0000 265.0000 15.20000000023456"
    }
]

class CelesTrakClient:
    def __init__(self):
        self.headers = {"User-Agent": USER_AGENT}
        self.ttl_seconds = CELESTRAK_CACHE_TTL_HOURS * 3600

    def parse_tle_text(self, raw_text: str) -> List[Dict[str, str]]:
        lines = [line.strip() for line in raw_text.strip().splitlines() if line.strip()]
        satellites = []
        i = 0
        while i < len(lines):
            # Check for 3-line format (Name, Line 1, Line 2)
            if lines[i].startswith("1 ") and i + 1 < len(lines) and lines[i+1].startswith("2 "):
                satellites.append({
                    "name": f"SAT-{lines[i][2:7].strip()}",
                    "line1": lines[i],
                    "line2": lines[i+1]
                })
                i += 2
            elif i + 2 < len(lines) and lines[i+1].startswith("1 ") and lines[i+2].startswith("2 "):
                satellites.append({
                    "name": lines[i],
                    "line1": lines[i+1],
                    "line2": lines[i+2]
                })
                i += 3
            else:
                i += 1
        return satellites

    async def get_active_satellites(self) -> List[Dict[str, Any]]:
        cache_key = "celestrak_active_leo"
        now = time.time()

        # 1. Check local SQLite cache
        async for db in get_db():
            async with db.execute(
                "SELECT data, expires_at FROM tle_cache WHERE query_key = ?",
                (cache_key,)
            ) as cursor:
                row = await cursor.fetchone()
                if row and row["expires_at"] > now:
                    try:
                        parsed = self.parse_tle_text(row["data"])
                        if parsed:
                            return parsed
                    except Exception:
                        pass

        # 2. Try fetching from CelesTrak live API
        try:
            url = f"{CELESTRAK_BASE_URL}?GROUP=active&FORMAT=tle"
            is_serverless = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
            req_timeout = 3.5 if is_serverless else 10.0
            async with httpx.AsyncClient(headers=self.headers, timeout=req_timeout) as client:
                resp = await client.get(url)
                if resp.status_code == 200 and len(resp.text) > 100:
                    raw_data = resp.text
                    # Save to cache
                    async for db in get_db():
                        await db.execute(
                            "INSERT OR REPLACE INTO tle_cache (query_key, data, fetched_at, expires_at) VALUES (?, ?, ?, ?)",
                            (cache_key, raw_data, now, now + self.ttl_seconds)
                        )
                        await db.commit()
                    return self.parse_tle_text(raw_data)
        except Exception:
            # Downstream or network unavailable, fall back cleanly to seed catalog
            pass

        # 3. Offline seed catalog fallback
        return ACTIVE_SATELLITES_SEED

    async def get_parent_tle(self, norad_id: int) -> Optional[Tuple[str, str]]:
        # Check historical seeds first
        for ev in HISTORICAL_SEEDS.values():
            if ev["norad_id"] == norad_id:
                return ev["line1"], ev["line2"]

        # Attempt CelesTrak query
        try:
            url = f"{CELESTRAK_BASE_URL}?CATNR={norad_id}&FORMAT=tle"
            async with httpx.AsyncClient(headers=self.headers, timeout=8.0) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    parsed = self.parse_tle_text(resp.text)
                    if parsed:
                        return parsed[0]["line1"], parsed[0]["line2"]
        except Exception:
            pass
        return None

