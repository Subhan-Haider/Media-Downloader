#!/usr/bin/env python3
"""
High-definition image enhancement & deblur utility.
Uses PIL Lanczos super-sampling, unsharp masking, and edge contrast recovery.
"""

import sys
import os
from PIL import Image, ImageFilter, ImageEnhance

def enhance_image(input_path, output_path, scale=2.0):
    try:
        with Image.open(input_path) as img:
            # Convert mode safely
            if img.mode in ('P', 'PA'):
                img = img.convert('RGBA')
            elif img.mode not in ('RGB', 'RGBA'):
                img = img.convert('RGB')

            w, h = img.size
            new_w = int(w * scale)
            new_h = int(h * scale)

            # High-quality Lanczos resampling
            upscaled = img.resize((new_w, new_h), Image.Resampling.LANCZOS)

            # Adaptive unsharp masking to remove zoom blur and sharpen high-frequency details
            sharpened = upscaled.filter(ImageFilter.UnsharpMask(radius=2, percent=160, threshold=2))

            # Subtle contrast enhancement to make edges crisp
            enhancer = ImageEnhance.Contrast(sharpened)
            enhanced = enhancer.enhance(1.06)

            # Save as optimized JPEG or PNG
            ext = os.path.splitext(output_path)[1].lower()
            if ext in ('.jpg', '.jpeg'):
                enhanced.save(output_path, 'JPEG', quality=95, optimize=True)
            elif ext == '.webp':
                enhanced.save(output_path, 'WEBP', quality=95)
            else:
                enhanced.save(output_path, 'PNG', optimize=True)

            print(f"OK:{output_path}")
            return True
    except Exception as e:
        sys.stderr.write(f"Enhance error: {e}\n")
        return False

if __name__ == '__main__':
    if len(sys.argv) < 3:
        print("Usage: image_enhancer.py <input_path> <output_path> [scale]")
        sys.exit(1)

    in_file = sys.argv[1]
    out_file = sys.argv[2]
    s = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0
    success = enhance_image(in_file, out_file, s)
    sys.exit(0 if success else 1)
