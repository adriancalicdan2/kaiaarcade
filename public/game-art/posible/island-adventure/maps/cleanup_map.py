from pathlib import Path

import cv2
import numpy as np
from PIL import Image


MAP_DIR = Path(__file__).resolve().parent
SOURCE = MAP_DIR / "overworld-rpg-clean.png"
REFERENCE = MAP_DIR / "overworld.png"
CLEAN = MAP_DIR / "overworld-clean.png"
COMPARISON = MAP_DIR / "overworld-comparison.png"


def modal_color(image: np.ndarray, box: tuple[int, int, int, int]) -> np.ndarray:
    x1, y1, x2, y2 = box
    pixels, counts = np.unique(
        image[y1:y2, x1:x2].reshape(-1, 3), axis=0, return_counts=True
    )
    return pixels[counts.argmax()]


def fill_rect(
    image: np.ndarray,
    box: tuple[int, int, int, int],
    color: np.ndarray,
) -> None:
    x1, y1, x2, y2 = box
    image[y1:y2, x1:x2] = color


def erase_sparkle(
    image: np.ndarray,
    box: tuple[int, int, int, int],
    background: np.ndarray,
) -> int:
    x1, y1, x2, y2 = box
    roi = image[y1:y2, x1:x2]
    r, g, b = roi[..., 0], roi[..., 1], roi[..., 2]
    mask = ((r > 175) & (g > 125) & (r > b * 1.25)) | (
        (r > 220) & (g > 220) & (b > 205)
    )
    mask = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    count = int(mask.sum())
    roi[mask] = background
    return count


def aligned_reference() -> np.ndarray:
    with Image.open(REFERENCE) as opened:
        original = np.asarray(opened.convert("RGB"))
    if original.shape[:2] != (1096, 2048):
        raise ValueError(f"Unexpected reference dimensions: {original.shape[1]}x{original.shape[0]}")

    cropped = original[30:1066, 29:2019]
    padded = np.full((1120, 1990, 3), (11, 124, 244), dtype=np.uint8)
    padded[42:42 + cropped.shape[0]] = cropped
    return cv2.resize(padded, (3840, 2160), interpolation=cv2.INTER_NEAREST)


def repair_marked_areas(
    image: np.ndarray,
    before: np.ndarray,
    grass: np.ndarray,
) -> None:
    wall_samples = before[570:667, 2755:2765]
    for y, row in enumerate(wall_samples, start=570):
        neutral = row[
            (row.min(axis=1) > 150) & (np.ptp(row, axis=1) < 45)
        ]
        if neutral.size == 0:
            neutral = before[y, 2690:2710]
        image[y, 2720:2765] = np.median(neutral, axis=0).astype(np.uint8)

    road = modal_color(before, (1260, 800, 1280, 815))
    curb = modal_color(before, (1260, 820, 1280, 825))
    lane_marking = modal_color(before, (1384, 941, 1396, 984))
    image[794:820, 1280:1400] = road
    image[820:825, 1240:1364] = curb
    image[825:875, 1280:1354] = grass
    image[825:875, 1354:1364] = curb
    image[820:875, 1364:1400] = road
    image[795:837, 1384:1396] = lane_marking
    image[866:905, 1384:1396] = lane_marking

    image[1238:1312, 2735:2758] = before[1238:1312, 2712:2735]
    fill_rect(image, (2668, 1328, 2718, 1354), grass)
    fill_rect(image, (1250, 1575, 1310, 1596), grass)


def main() -> None:
    with Image.open(SOURCE) as opened:
        before = np.asarray(opened.convert("RGB")).copy()

    height, width = before.shape[:2]
    if (width, height) != (3840, 2160):
        raise ValueError(f"Expected a 3840x2160 draft, got {width}x{height}")

    restored = before.copy()
    grass = modal_color(before, (2110, 1560, 2130, 1580))
    ocean = modal_color(before, (3500, 1600, 3520, 1620))
    reference = aligned_reference()

    for box in (
        (735, 395, 790, 465),
        (1205, 415, 1265, 480),
        (2775, 285, 2840, 350),
        (650, 535, 750, 580),
    ):
        fill_rect(restored, box, ocean)

    sparkle_regions = (
        ((1285, 835, 1370, 895), grass),
        ((1595, 1285, 1665, 1345), grass),
        ((1305, 1385, 1365, 1460), grass),
        ((1640, 1300, 1680, 1380), grass),
        ((2035, 1365, 2120, 1435), grass),
        ((2565, 1325, 2635, 1400), grass),
        ((2870, 1075, 2930, 1150), grass),
        ((3120, 1065, 3190, 1155), ocean),
    )
    for box, color in sparkle_regions:
        erase_sparkle(restored, box, color)

    fill_rect(restored, (1305, 1460, 1355, 1565), grass)
    fill_rect(restored, (2015, 1602, 2125, 1642), grass)
    fill_rect(restored, (2270, 305, 2310, 332), ocean)
    fill_rect(restored, (3395, 1480, 3505, 1555), ocean)

    sign = reference[833:935, 1087:1258].copy()
    sign[17:97, 0:170] = (234, 208, 191)
    restored[833:935, 1087:1258] = sign
    fill_rect(restored, (3094, 1065, 3170, 1135), ocean)
    fill_rect(restored, (1331, 1397, 1340, 1441), grass)
    fill_rect(restored, (1316, 1411, 1357, 1424), grass)
    fill_rect(restored, (1654, 1310, 1665, 1330), grass)

    y1, y2 = 1350, 1379
    restored[y1:y2, 2858:2954] = cv2.flip(before[y1:y2, 3069:3165], 1)

    repair_marked_areas(restored, before, grass)

    Image.fromarray(restored).save(CLEAN, format="PNG", optimize=True)
    comparison = Image.new("RGB", (width * 2, height), (11, 124, 244))
    comparison.paste(Image.fromarray(before), (0, 0))
    comparison.paste(Image.fromarray(restored), (width, 0))
    comparison.save(COMPARISON, format="PNG", optimize=True)

    changed = np.any(before != restored, axis=2)
    print(f"Saved {CLEAN.name} ({width}x{height}); changed {changed.sum():,} pixels.")
    print(f"Saved {COMPARISON.name} ({width * 2}x{height}; before | after).")


if __name__ == "__main__":
    main()
