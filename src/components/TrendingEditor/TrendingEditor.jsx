'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { restrictToVerticalAxis, restrictToParentElement } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { Flame, GripVertical, Plus, Trash2, Save, RotateCcw, ExternalLink, Link2 } from 'lucide-react';
import TrendingBar from '../TrendingBar/TrendingBar';
import { MAX_NAME, MAX_TRENDING, formatSearches, normalizeTrendingUrl, parseSearches } from '@/lib/trending';
import './TrendingEditor.css';

let tempId = 0;
// ค่าที่ใช้เทียบว่ามีการแก้ที่ยังไม่บันทึก (ไม่สน key ภายใน)
const snapshot = (list) => JSON.stringify(list.map((r) => [r.name, r.searches, r.url]));
const newKey = () => `new-${Date.now()}-${tempId++}`;

// แปลงข้อมูลจาก API เป็นแถวในฟอร์ม (ยอดค้นหาเก็บเป็นข้อความเพื่อให้พิมพ์ 125K ได้)
const toRows = (items) =>
  items.map((t) => ({ key: `id-${t.id}`, name: t.name, searches: t.searches ? formatSearches(t.searches) : '', url: t.url || '' }));

function validateRow(row) {
  const errors = {};
  if (!row.name.trim()) errors.name = 'ใส่ชื่อเกม';
  else if (row.name.trim().length > MAX_NAME) errors.name = `ยาวเกิน ${MAX_NAME} ตัวอักษร`;
  if (parseSearches(row.searches) === null) errors.searches = 'ใช้ตัวเลข เช่น 125000 หรือ 125K';
  if (normalizeTrendingUrl(row.url) === null) errors.url = 'ใช้ https://... หรือ /หน้าในเว็บ';
  return errors;
}

function SortableRow({ row, rank, errors, onChange, onRemove }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: row.key,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const url = normalizeTrendingUrl(row.url);
  const searches = parseSearches(row.searches);

  return (
    <li ref={setNodeRef} style={style} className={`trend-edit__row ${isDragging ? 'is-dragging' : ''}`}>
      <button
        type="button"
        ref={setActivatorNodeRef}
        className="trend-edit__handle"
        aria-label={`ลากเพื่อย้ายอันดับ ${rank} ${row.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical size={18} />
      </button>
      <span className="trend-edit__rank">#{rank}</span>

      <label className="trend-edit__field trend-edit__field--name">
        <span>ชื่อเกม</span>
        <input
          value={row.name}
          maxLength={MAX_NAME}
          placeholder="เช่น GTA VI"
          onChange={(e) => onChange({ ...row, name: e.target.value })}
          aria-invalid={Boolean(errors.name)}
        />
        {errors.name && <em>{errors.name}</em>}
      </label>

      <label className="trend-edit__field trend-edit__field--searches">
        <span>ยอดค้นหา</span>
        <input
          value={row.searches}
          inputMode="decimal"
          placeholder="125K"
          onChange={(e) => onChange({ ...row, searches: e.target.value })}
          aria-invalid={Boolean(errors.searches)}
        />
        {errors.searches ? (
          <em>{errors.searches}</em>
        ) : (
          searches > 0 && <small>แสดงเป็น {formatSearches(searches)}</small>
        )}
      </label>

      <label className="trend-edit__field trend-edit__field--url">
        <span>ลิงก์ (กดแล้วไปที่ไหน)</span>
        <div className="trend-edit__url">
          <input
            value={row.url}
            placeholder="https://... หรือ /article/12 (เว้นว่าง = ไม่มีลิงก์)"
            onChange={(e) => onChange({ ...row, url: e.target.value })}
            aria-invalid={Boolean(errors.url)}
          />
          {url && (
            <a href={url} target="_blank" rel="noopener noreferrer" aria-label="ลองเปิดลิงก์" title="ลองเปิดลิงก์">
              <ExternalLink size={15} />
            </a>
          )}
        </div>
        {errors.url && <em>{errors.url}</em>}
      </label>

      <button type="button" className="trend-edit__remove" onClick={onRemove} aria-label={`ลบ ${row.name || 'รายการนี้'}`}>
        <Trash2 size={16} />
      </button>
    </li>
  );
}

// หน้าทีมงาน: จัดการแถบ Trending หน้าแรก
export default function TrendingEditor() {
  const [rows, setRows] = useState([]);
  const [saved, setSaved] = useState('[]');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [showErrors, setShowErrors] = useState(false);
  const listEndRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const load = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch('/api/trending', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'โหลดรายการไม่สำเร็จ');
      const next = toRows(data.items || []);
      setRows(next);
      setSaved(snapshot(next));
      setShowErrors(false);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- โหลดรายการครั้งแรก
    load();
  }, [load]);

  const errorsByKey = useMemo(() => Object.fromEntries(rows.map((r) => [r.key, validateRow(r)])), [rows]);
  const hasErrors = Object.values(errorsByKey).some((e) => Object.keys(e).length);
  const dirty = snapshot(rows) !== saved;

  const preview = rows
    .filter((r) => r.name.trim())
    .map((r) => ({ id: r.key, name: r.name.trim(), searches: parseSearches(r.searches) || 0, url: normalizeTrendingUrl(r.url) || '' }));

  const rankOf = (key) => rows.findIndex((r) => r.key === key) + 1;
  const label = (key) => rows.find((r) => r.key === key)?.name || `อันดับ ${rankOf(key)}`;

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    setRows((list) => {
      const from = list.findIndex((r) => r.key === active.id);
      const to = list.findIndex((r) => r.key === over.id);
      return arrayMove(list, from, to);
    });
  };

  const addRow = () => {
    if (rows.length >= MAX_TRENDING) return;
    setRows((list) => [...list, { key: newKey(), name: '', searches: '', url: '' }]);
    requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      listEndRef.current?.previousElementSibling?.querySelector('input')?.focus();
    });
  };

  const save = async () => {
    setShowErrors(true);
    if (hasErrors) {
      setMessage({ type: 'error', text: 'มีช่องที่ยังไม่ถูกต้อง (ขอบสีแดง)' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const items = rows.map((r) => ({
        name: r.name.trim(),
        searches: parseSearches(r.searches) || 0,
        url: normalizeTrendingUrl(r.url) || '',
      }));
      const res = await fetch('/api/trending', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `บันทึกไม่สำเร็จ (${res.status})`);
      const next = toRows(data.items || []);
      setRows(next);
      setSaved(snapshot(next));
      setShowErrors(false);
      setMessage({ type: 'ok', text: `บันทึกแล้ว ${next.length} รายการ — หน้าแรกอัปเดตทันที` });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="trend-edit">
      <div className="trend-edit__head">
        <div>
          <h3><Flame size={20} /> แถบ Trending หน้าแรก</h3>
          <p>ลาก <GripVertical size={13} /> เพื่อจัดอันดับ (บนสุด = #1) · ใส่ลิงก์ให้กดไปหน้าในเว็บหรือเว็บอื่นได้ · กดบันทึกแล้วหน้าแรกเปลี่ยนทันที</p>
        </div>
      </div>

      <div className="trend-edit__preview">
        <span className="trend-edit__preview-label">ตัวอย่างบนหน้าแรก</span>
        {preview.length ? <TrendingBar items={preview} preview /> : <div className="trend-edit__preview-empty">ไม่มีรายการ — แถบนี้จะถูกซ่อนจากหน้าแรก</div>}
      </div>

      {loading ? (
        <div className="trend-edit__empty">กำลังโหลด…</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis, restrictToParentElement]}
          onDragEnd={handleDragEnd}
          accessibility={{
            screenReaderInstructions: { draggable: 'กด Space เพื่อจับ ใช้ลูกศรขึ้น/ลงเพื่อย้าย แล้วกด Space อีกครั้งเพื่อวาง' },
            announcements: {
              onDragStart: ({ active }) => `จับ ${label(active.id)} แล้ว`,
              onDragOver: ({ active, over }) => (over ? `${label(active.id)} อยู่ที่อันดับ ${rankOf(over.id)}` : ''),
              onDragEnd: ({ active, over }) => (over ? `วาง ${label(active.id)} ที่อันดับ ${rankOf(over.id)}` : `วาง ${label(active.id)}`),
              onDragCancel: ({ active }) => `ยกเลิกการย้าย ${label(active.id)}`,
            },
          }}
        >
          <SortableContext items={rows.map((r) => r.key)} strategy={verticalListSortingStrategy}>
            <ol className="trend-edit__list">
              {rows.map((row, i) => (
                <SortableRow
                  key={row.key}
                  row={row}
                  rank={i + 1}
                  errors={showErrors ? errorsByKey[row.key] : {}}
                  onChange={(next) => setRows((list) => list.map((r) => (r.key === row.key ? next : r)))}
                  onRemove={() => setRows((list) => list.filter((r) => r.key !== row.key))}
                />
              ))}
              <li ref={listEndRef} aria-hidden className="trend-edit__list-end" />
            </ol>
          </SortableContext>
        </DndContext>
      )}

      {!loading && rows.length === 0 && <div className="trend-edit__empty">ยังไม่มีรายการ กด "เพิ่มเกม" เพื่อเริ่ม</div>}

      <div className="trend-edit__actions">
        <button type="button" className="trend-edit__add" onClick={addRow} disabled={loading || rows.length >= MAX_TRENDING}>
          <Plus size={16} /> เพิ่มเกม {rows.length >= MAX_TRENDING && `(ครบ ${MAX_TRENDING} แล้ว)`}
        </button>
        <div className="trend-edit__actions-right">
          {dirty && <span className="trend-edit__dirty">ยังไม่ได้บันทึก</span>}
          <button type="button" className="trend-edit__reset" onClick={load} disabled={loading || saving || !dirty}>
            <RotateCcw size={15} /> ยกเลิกการแก้
          </button>
          <button type="button" className="trend-edit__save" onClick={save} disabled={loading || saving || !dirty}>
            <Save size={16} /> {saving ? 'กำลังบันทึก…' : 'บันทึก'}
          </button>
        </div>
      </div>

      {message && <div className={`trend-edit__msg trend-edit__msg--${message.type}`}>{message.text}</div>}

      <p className="trend-edit__note">
        <Link2 size={13} /> ลิงก์เว็บอื่น (https://...) จะเปิดในแท็บใหม่ · ลิงก์ที่ขึ้นต้นด้วย / เป็นหน้าในเว็บเรา เช่น <code>/article/12</code>, <code>/tag/GTA</code>
      </p>
    </div>
  );
}
