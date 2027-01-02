import { useEffect, useRef, useState, type ReactNode } from 'react';
import ZoomControls, { useSceneZoom, useZoomGestures } from './ZoomControls';

/**
 * Zoomable room canvas for scenes whose size comes from their content. The
 * frame/scene pair matches the fixed-size rooms, so exports restore 1:1 zoom.
 */
export default function ZoomScene({ children }: { children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const zoom = useSceneZoom({ contentWidth: size.width, contentHeight: size.height, autoFitWidth: size.width });
  useZoomGestures({ setScale: zoom.setScale, targetRef: zoom.containerRef });

  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => setSize(prev => (
      prev.width === el.offsetWidth && prev.height === el.offsetHeight ? prev : { width: el.offsetWidth, height: el.offsetHeight }
    ));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const measured = size.width > 0;
  return <div className="space-y-2">
    <div className="flex justify-end">
      <ZoomControls scale={zoom.scale} onZoomIn={zoom.zoomIn} onZoomOut={zoom.zoomOut} onFit={zoom.fitToScreen} onReset={zoom.reset} />
    </div>
    <div ref={zoom.containerRef} className="overflow-auto pb-[max(0.5rem,env(safe-area-inset-bottom))] max-h-[80vh]">
      <div className="mx-auto" data-zoom-frame="true" style={measured ? { width: size.width * zoom.scale, height: size.height * zoom.scale } : undefined}>
        <div style={{ ...(measured ? { width: size.width, height: size.height } : {}), transform: `scale(${zoom.scale})`, transformOrigin: 'top left' }}>
          <div ref={contentRef} className="w-max">{children}</div>
        </div>
      </div>
    </div>
  </div>;
}
