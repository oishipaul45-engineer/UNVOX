from pathlib import Path
import cv2
import numpy as np

path = Path("frontend/public/unvox-live/art/insight.webp")
backup = path.with_name("insight.original.webp")

if not path.exists():
    raise SystemExit(f"Artwork not found: {path}")

if not backup.exists():
    backup.write_bytes(path.read_bytes())

image = cv2.imread(str(backup), cv2.IMREAD_COLOR)
if image is None:
    raise SystemExit("Could not read original artwork")

h, w = image.shape[:2]

# Target the unwanted letters on the upper-left edge.
# Leave the central accessibility network untouched.
mask = np.zeros((h, w), dtype=np.uint8)
cv2.rectangle(
    mask,
    (0, int(h * 0.12)),
    (int(w * 0.23), int(h * 0.55)),
    255,
    -1
)

clean = cv2.inpaint(image, mask, 7, cv2.INPAINT_TELEA)

if not cv2.imwrite(str(path), clean):
    raise SystemExit("Could not save cleaned artwork")

print("Original artwork backed up:", backup)
print("Text-removal pass saved:", path)
