import { useEffect, useState } from 'react';

export function useImagePalette(url: string | null): [string, string] | null {
    const [palette, setPalette] = useState<[string, string] | null>(null);

    useEffect(() => {
        if (!url) {
            setPalette(null);
            return;
        }
        let cancelled = false;
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = 32;
                const context = canvas.getContext('2d');
                if (!context) return;
                context.drawImage(image, 0, 0, 32, 32);
                const pixels = context.getImageData(0, 0, 32, 32).data;
                let red = 0, green = 0, blue = 0, count = 0;
                for (let i = 0; i < pixels.length; i += 4) {
                    if (pixels[i + 3] < 128) continue;
                    red += pixels[i]; green += pixels[i + 1]; blue += pixels[i + 2]; count++;
                }
                if (!count || cancelled) return;
                const first = [red / count, green / count, blue / count].map(Math.round);
                const second = first.map(value => Math.round(value * 0.6));
                setPalette([`rgb(${first.join(',')})`, `rgb(${second.join(',')})`]);
            } catch {
                if (!cancelled) setPalette(null);
            }
        };
        image.onerror = () => { if (!cancelled) setPalette(null); };
        image.src = url;
        return () => { cancelled = true; };
    }, [url]);

    return palette;
}
