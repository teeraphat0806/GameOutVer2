// สร้าง/อัปเดตบัญชีทีมงาน: npm run staff:create -- <email> <password> [admin|editor|staff]
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import postgres from 'postgres';

const [email, password, role = 'editor'] = process.argv.slice(2);
if (!email || !password) {
  console.error('วิธีใช้: npm run staff:create -- <email> <password> [admin|editor|staff]');
  process.exit(1);
}
if (!['admin', 'editor', 'staff'].includes(role)) {
  console.error('role ต้องเป็น admin, editor หรือ staff');
  process.exit(1);
}
if (password.length < 8) {
  console.error('รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const hash = await bcrypt.hash(password, 12);
await sql`
  insert into users (email, password_hash, role)
  values (${email.trim().toLowerCase()}, ${hash}, ${role})
  on conflict (email) do update set password_hash = excluded.password_hash, role = excluded.role
`;
console.log(`บันทึกบัญชีทีมงาน ${email} (${role}) แล้ว`);
await sql.end();
