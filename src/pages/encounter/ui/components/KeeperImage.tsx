import { useEffect, useRef } from "react";
import { lang } from "../../../../shared/lib/index.js";

export function KeeperImage({src, name}: {src:string; name:string}) {
	const viewport = useRef<HTMLDivElement>(null);
	const image = useRef<HTMLImageElement>(null);

	useEffect(() => {
		const box = viewport.current;
		const img = image.current;
		if (!box || !img) return;
		let scale = 1, x = 0, y = 0;
		let drag: {id:number; x:number; y:number} | undefined;

		// Translate in viewport pixels. At 1x the image always returns to its fitted position.
		function render() {
			if (!box || !img) return;
			x = Math.min(0, Math.max(box.clientWidth * (1 - scale), x));
			y = Math.min(0, Math.max(box.clientHeight * (1 - scale), y));
			img.style.transform = "translate("+x+"px,"+y+"px) scale("+scale+")";
			box.style.cursor = scale === 1 ? "zoom-in" : drag ? "grabbing" : "grab";
		}
		const wheel = (event:WheelEvent) => {
			if (event.ctrlKey || !event.deltaY) return;
			event.preventDefault();
			event.stopPropagation();
			const rect = box.getBoundingClientRect();
			const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
			const next = Math.max(1, Math.min(10, scale * Math.exp(-event.deltaY * unit * 0.002)));
			const ratio = next / scale;
			// Keep the image point under the pointer stationary.
			x = x * ratio + (event.clientX - rect.left) * (1 - ratio);
			y = y * ratio + (event.clientY - rect.top) * (1 - ratio);
			scale = next;
			render();
		};
		const start = (e:PointerEvent) => {
			if (scale === 1 || e.button !== 0 || drag) return;
			box.setPointerCapture(e.pointerId);
			drag = {id:e.pointerId,x:e.clientX-x,y:e.clientY-y};
			render();
		};
		const move = (e:PointerEvent) => {
			if (drag?.id !== e.pointerId) return;
			x = e.clientX - drag.x;
			y = e.clientY - drag.y;
			render();
		};
		const end = () => { drag = undefined; render(); };
		const reset = () => { scale = 1; end(); };
		const observer = new ResizeObserver(render);
		observer.observe(box);
		reset();
		box.addEventListener("wheel", wheel, {passive:false});
		box.addEventListener("pointerdown", start);
		box.addEventListener("pointermove", move);
		box.addEventListener("lostpointercapture", end);
		box.addEventListener("dblclick", reset);
		return () => {
			observer.disconnect();
			box.removeEventListener("wheel", wheel);
			box.removeEventListener("pointerdown", start);
			box.removeEventListener("pointermove", move);
			box.removeEventListener("lostpointercapture", end);
			box.removeEventListener("dblclick", reset);
		};
	}, [src]);

	return <div ref={viewport} className="EncounterBoard__keeperImage"
		title={lang.getLanguage()==="uk" ? "Колесо — масштаб · Перетягування — рух · Подвійний клік — скинути" : "Scroll to zoom · Drag to pan · Double-click to reset"}>
		<img ref={image} className="EncounterBoard__image" alt={name} src={src} draggable={false}/>
	</div>;
}
