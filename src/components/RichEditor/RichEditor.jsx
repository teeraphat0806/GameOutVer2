'use client';

import { useEffect, useRef, useState } from 'react';
import { useEditor, EditorContent, useEditorState } from '@tiptap/react';
import { BubbleMenu, FloatingMenu } from '@tiptap/react/menus';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Heading2,
  Heading3,
  Quote,
  List,
  ListOrdered,
  Minus,
  Link2,
  ImagePlus,
  Undo2,
  Redo2,
  Loader2,
  Plus,
} from 'lucide-react';
import { uploadImage } from '@/services/apiDb';
import './RichEditor.css';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function ToolButton({ onClick, active, disabled, label, children }) {
  return (
    <button
      type="button"
      className={`rte-btn ${active ? 'rte-btn--active' : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active || undefined}
    >
      {children}
    </button>
  );
}

/**
 * ตัวเขียนบทความแบบ Medium (Tiptap)
 * - แถบเครื่องมือด้านบน + เมนูลอยเมื่อเลือกข้อความ
 * - ปุ่ม + ที่บรรทัดว่างสำหรับแทรกรูป/หัวข้อ ณ ตำแหน่งนั้น
 * - วาง (Ctrl+V) หรือลากรูปมาวางในเนื้อหาได้ รูปจะอัปโหลดขึ้น storage อัตโนมัติ
 */
export default function RichEditor({ value = '', onChange, placeholder = 'เริ่มเขียนเนื้อหาข่าวที่นี่…' }) {
  const fileInputRef = useRef(null);
  const insertPosRef = useRef(null);
  const [uploading, setUploading] = useState(0);
  const editorRef = useRef(null);

  // อัปโหลดรูปแล้วแทรกตรงตำแหน่งที่ต้องการ (ไม่ส่งตำแหน่ง = ตำแหน่งเคอร์เซอร์)
  const insertImages = async (files, pos) => {
    const editor = editorRef.current;
    const images = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (!editor || !images.length) return;

    for (const file of images) {
      if (file.size > MAX_IMAGE_BYTES) {
        alert(`รูป ${file.name} ใหญ่เกิน 10MB`);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const src = await uploadImage(file, 'articles');
        const chain = editor.chain().focus();
        if (typeof pos === 'number') chain.insertContentAt(pos, { type: 'image', attrs: { src, alt: '' } });
        else chain.setImage({ src, alt: '' });
        chain.run();
      } catch (err) {
        alert(`อัปโหลดรูปไม่สำเร็จ: ${err?.message || err}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: 'https' },
      }),
      Image.configure({ HTMLAttributes: { class: 'rte-image', loading: 'lazy' } }),
      Placeholder.configure({ placeholder }),
    ],
    content: value || '',
    editorProps: {
      attributes: { class: 'rte-content article-rich' },
      handlePaste: (view, event) => {
        const files = event.clipboardData?.files;
        if (files?.length && Array.from(files).some((f) => f.type.startsWith('image/'))) {
          event.preventDefault();
          insertImages(files);
          return true;
        }
        return false;
      },
      handleDrop: (view, event) => {
        const files = event.dataTransfer?.files;
        if (files?.length && Array.from(files).some((f) => f.type.startsWith('image/'))) {
          event.preventDefault();
          const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
          insertImages(files, coords?.pos);
          return true;
        }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChange?.(ed.isEmpty ? '' : ed.getHTML());
    },
  });
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const state = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      if (!ed) return {};
      return {
        bold: ed.isActive('bold'),
        italic: ed.isActive('italic'),
        underline: ed.isActive('underline'),
        strike: ed.isActive('strike'),
        h2: ed.isActive('heading', { level: 2 }),
        h3: ed.isActive('heading', { level: 3 }),
        quote: ed.isActive('blockquote'),
        bullet: ed.isActive('bulletList'),
        ordered: ed.isActive('orderedList'),
        link: ed.isActive('link'),
        canUndo: ed.can().undo(),
        canRedo: ed.can().redo(),
        chars: ed.getText().trim().length,
      };
    },
  }) || {};

  const pickImage = (atCursor = true) => {
    insertPosRef.current = atCursor ? undefined : editor?.state.selection.from;
    fileInputRef.current?.click();
  };

  const setLink = () => {
    if (!editor) return;
    const previous = editor.getAttributes('link').href || '';
    const url = window.prompt('ใส่ลิงก์ (เว้นว่างเพื่อลบลิงก์)', previous || 'https://');
    if (url === null) return;
    const chain = editor.chain().focus().extendMarkRange('link');
    if (!url.trim() || url.trim() === 'https://') chain.unsetLink().run();
    else chain.setLink({ href: url.trim() }).run();
  };

  if (!editor) {
    return <div className="rte rte--loading">กำลังโหลดตัวเขียน…</div>;
  }

  const c = () => editor.chain().focus();

  return (
    <div className="rte">
      <div className="rte-toolbar" role="toolbar" aria-label="เครื่องมือจัดรูปแบบ">
        <ToolButton label="หัวข้อใหญ่" active={state.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 size={18} /></ToolButton>
        <ToolButton label="หัวข้อย่อย" active={state.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 size={18} /></ToolButton>
        <span className="rte-sep" />
        <ToolButton label="ตัวหนา (Ctrl+B)" active={state.bold} onClick={() => c().toggleBold().run()}><Bold size={17} /></ToolButton>
        <ToolButton label="ตัวเอียง (Ctrl+I)" active={state.italic} onClick={() => c().toggleItalic().run()}><Italic size={17} /></ToolButton>
        <ToolButton label="ขีดเส้นใต้ (Ctrl+U)" active={state.underline} onClick={() => c().toggleUnderline().run()}><UnderlineIcon size={17} /></ToolButton>
        <ToolButton label="ขีดฆ่า" active={state.strike} onClick={() => c().toggleStrike().run()}><Strikethrough size={17} /></ToolButton>
        <ToolButton label="ลิงก์" active={state.link} onClick={setLink}><Link2 size={17} /></ToolButton>
        <span className="rte-sep" />
        <ToolButton label="คำพูด / ไฮไลต์" active={state.quote} onClick={() => c().toggleBlockquote().run()}><Quote size={17} /></ToolButton>
        <ToolButton label="รายการจุด" active={state.bullet} onClick={() => c().toggleBulletList().run()}><List size={17} /></ToolButton>
        <ToolButton label="รายการตัวเลข" active={state.ordered} onClick={() => c().toggleOrderedList().run()}><ListOrdered size={17} /></ToolButton>
        <ToolButton label="เส้นคั่น" onClick={() => c().setHorizontalRule().run()}><Minus size={17} /></ToolButton>
        <span className="rte-sep" />
        <button
          type="button"
          className="rte-btn rte-btn--image"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => pickImage(true)}
          title="แทรกรูปตรงตำแหน่งเคอร์เซอร์"
        >
          {uploading ? <Loader2 size={17} className="rte-spin" /> : <ImagePlus size={17} />}
          <span>{uploading ? 'กำลังอัปโหลด…' : 'แทรกรูป'}</span>
        </button>
        <span className="rte-toolbar__spacer" />
        <ToolButton label="ย้อนกลับ (Ctrl+Z)" disabled={!state.canUndo} onClick={() => c().undo().run()}><Undo2 size={17} /></ToolButton>
        <ToolButton label="ทำซ้ำ (Ctrl+Y)" disabled={!state.canRedo} onClick={() => c().redo().run()}><Redo2 size={17} /></ToolButton>
      </div>

      {/* เมนูลอยเมื่อเลือกข้อความ */}
      <BubbleMenu
        editor={editor}
        className="rte-bubble"
        shouldShow={({ editor: ed, state: st }) => !st.selection.empty && !ed.isActive('image')}
      >
        <ToolButton label="ตัวหนา" active={state.bold} onClick={() => c().toggleBold().run()}><Bold size={16} /></ToolButton>
        <ToolButton label="ตัวเอียง" active={state.italic} onClick={() => c().toggleItalic().run()}><Italic size={16} /></ToolButton>
        <ToolButton label="ขีดเส้นใต้" active={state.underline} onClick={() => c().toggleUnderline().run()}><UnderlineIcon size={16} /></ToolButton>
        <ToolButton label="ลิงก์" active={state.link} onClick={setLink}><Link2 size={16} /></ToolButton>
        <span className="rte-sep rte-sep--dark" />
        <ToolButton label="หัวข้อใหญ่" active={state.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></ToolButton>
        <ToolButton label="คำพูด" active={state.quote} onClick={() => c().toggleBlockquote().run()}><Quote size={16} /></ToolButton>
      </BubbleMenu>

      {/* ปุ่ม + ที่บรรทัดว่าง: แทรกรูป/หัวข้อตรงนั้นเลย */}
      <FloatingMenu
        editor={editor}
        className="rte-floating"
        shouldShow={({ editor: ed, state: st }) => {
          const { $from, empty } = st.selection;
          return (
            !ed.isEmpty
            && empty
            && $from.depth === 1
            && $from.parent.type.name === 'paragraph'
            && $from.parent.content.size === 0
          );
        }}
      >
        <span className="rte-floating__plus"><Plus size={16} /></span>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickImage(false)}>
          <ImagePlus size={15} /> รูปภาพ
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().toggleHeading({ level: 2 }).run()}>
          <Heading2 size={15} /> หัวข้อ
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().toggleBlockquote().run()}>
          <Quote size={15} /> คำพูด
        </button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => c().setHorizontalRule().run()}>
          <Minus size={15} /> เส้นคั่น
        </button>
      </FloatingMenu>

      <EditorContent editor={editor} />

      <div className="rte-footer">
        <span>💡 เลือกข้อความเพื่อจัดรูปแบบ · กด + ที่บรรทัดว่างเพื่อแทรกรูป · วางหรือลากรูปลงในเนื้อหาได้เลย</span>
        <span>{editor.getText().trim().length.toLocaleString('th-TH')} ตัวอักษร</span>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
        multiple
        hidden
        onChange={(e) => {
          insertImages(e.target.files, insertPosRef.current);
          e.target.value = '';
        }}
      />
    </div>
  );
}
