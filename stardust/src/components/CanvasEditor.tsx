"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CanvasContent, Point, Stroke } from "@/lib/canvas";
import { EMPTY_CONTENT } from "@/lib/canvas";

const COLORS = ["#f0f3fa", "#6d8cff", "#5eead4", "#fbbf24", "#fb7185", "#a78bfa"];
const SIZES = [3, 6, 12, 20];

type Props = { canvasId: string };

export function CanvasEditor({ canvasId }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const currentStroke = useRef<Stroke | null>(null);
  const [title, setTitle] = useState("未命名画布");
  const [content, setContent] = useState<CanvasContent>(EMPTY_CONTENT);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(6);
  const [status, setStatus] = useState("载入中…");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const redraw = useCallback((next: CanvasContent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = next.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const stroke of next.strokes) {
      if (stroke.points.length < 2) continue;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = stroke.size;
      ctx.strokeStyle = stroke.tool === "eraser" ? next.background : stroke.color;
      ctx.globalCompositeOperation = "source-over";
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i += 1) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/canvases/${canvasId}`, { cache: "no-store" });
      if (!res.ok) {
        if (!cancelled) setStatus("无法打开画布");
        return;
      }
      const data = (await res.json()) as {
        title: string;
        content: CanvasContent;
      };
      if (cancelled) return;
      setTitle(data.title);
      const next = data.content?.version === 1 ? data.content : EMPTY_CONTENT;
      setContent(next);
      setStatus("已载入");
      requestAnimationFrame(() => redraw(next));
    })();
    return () => {
      cancelled = true;
    };
  }, [canvasId, redraw]);

  useEffect(() => {
    redraw(content);
  }, [content, redraw]);

  function pointerPos(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const point = pointerPos(event);
    currentStroke.current = {
      tool,
      color,
      size,
      points: [point, point],
    };
    setDirty(true);
    setStatus("绘制中…");
  }

  function onPointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || !currentStroke.current) return;
    const point = pointerPos(event);
    currentStroke.current.points.push(point);
    const preview = {
      ...content,
      strokes: [...content.strokes, currentStroke.current],
    };
    redraw(preview);
  }

  function endStroke() {
    if (!drawing.current || !currentStroke.current) return;
    drawing.current = false;
    const stroke = currentStroke.current;
    currentStroke.current = null;
    setContent((prev) => ({
      ...prev,
      strokes: [...prev.strokes, stroke],
    }));
    setStatus("未保存");
  }

  function undo() {
    setContent((prev) => ({
      ...prev,
      strokes: prev.strokes.slice(0, -1),
    }));
    setDirty(true);
    setStatus("未保存");
  }

  function clearBoard() {
    setContent((prev) => ({ ...prev, strokes: [] }));
    setDirty(true);
    setStatus("未保存");
  }

  async function save() {
    setSaving(true);
    setStatus("保存中…");
    const canvas = canvasRef.current;
    const thumbnail = canvas?.toDataURL("image/jpeg", 0.55) ?? null;
    const res = await fetch(`/api/canvases/${canvasId}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, content, thumbnail }),
    });
    setSaving(false);
    if (!res.ok) {
      setStatus("保存失败");
      return;
    }
    setDirty(false);
    setStatus("已保存");
  }

  return (
    <div className="container">
      <header className="site-header">
        <Link href="/" className="logo">
          ✦ 星尘
        </Link>
        <ul className="nav-links">
          <li>
            <Link href="/studio">返回工作室</Link>
          </li>
        </ul>
        <button className="btn btn-primary btn-compact" onClick={save} disabled={saving || !dirty}>
          {saving ? "保存中…" : dirty ? "保存" : "已是最新"}
        </button>
      </header>

      <main className="page editor-shell">
        <div className="editor-bar">
          <input
            className="title-input"
            value={title}
            maxLength={80}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
              setStatus("未保存");
            }}
            aria-label="画布标题"
          />
          <p className="status-line">{status}</p>
        </div>

        <div className="editor-tools">
          <button
            type="button"
            className={`tool-chip ${tool === "pen" ? "active" : ""}`}
            onClick={() => setTool("pen")}
          >
            画笔
          </button>
          <button
            type="button"
            className={`tool-chip ${tool === "eraser" ? "active" : ""}`}
            onClick={() => setTool("eraser")}
          >
            橡皮
          </button>
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch ${color === c ? "active" : ""}`}
              style={{ background: c }}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
              aria-label={`颜色 ${c}`}
            />
          ))}
          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              className={`tool-chip ${size === s ? "active" : ""}`}
              onClick={() => setSize(s)}
            >
              {s}px
            </button>
          ))}
          <button type="button" className="tool-chip" onClick={undo}>
            撤销
          </button>
          <button type="button" className="tool-chip" onClick={clearBoard}>
            清空
          </button>
        </div>

        <div className="board-wrap">
          <canvas
            ref={canvasRef}
            width={1280}
            height={720}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            onPointerLeave={endStroke}
          />
        </div>
      </main>
    </div>
  );
}
