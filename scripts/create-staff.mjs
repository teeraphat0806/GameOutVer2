// สร้าง/อัปเดตบัญชีทีมงาน
//   แบบถามทีละช่อง (รหัสผ่านไม่แสดงบนจอ): npm run staff:create
//   แบบใส่ค่าในคำสั่ง:                    npm run staff:create -- <email> <password> [admin|editor|staff]
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import postgres from 'postgres';
import readline from 'node:readline/promises';

const ROLES = ['admin', 'editor', 'staff'];

async function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(question);
  rl.close();
  return answer.trim();
}

// อ่านรหัสผ่านโดยไม่แสดงตัวอักษร (แสดงเป็น *)
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (ch) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.off('data', onData);
        stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        stdout.write('\n');
        process.exit(130);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) {
          value = value.slice(0, -1);
          stdout.write('\b \b');
        }
      } else {
        value += ch;
        stdout.write('*'.repeat(ch.length));
      }
    };
    stdin.on('data', onData);
  });
}

let [email, password, role] = process.argv.slice(2);

if (!email) email = await ask('อีเมลทีมงาน: ');
if (!password) {
  if (!process.stdin.isTTY) {
    console.error('วิธีใช้: npm run staff:create -- <email> <password> [admin|editor|staff]');
    process.exit(1);
  }
  password = await askHidden('รหัสผ่าน (อย่างน้อย 8 ตัว): ');
  const confirm = await askHidden('ยืนยันรหัสผ่านอีกครั้ง: ');
  if (password !== confirm) {
    console.error('รหัสผ่านสองครั้งไม่ตรงกัน');
    process.exit(1);
  }
}
if (!role) role = (await ask('สิทธิ์ [admin/editor/staff] (ค่าเริ่มต้น admin): ')) || 'admin';

if (!email.includes('@')) {
  console.error('อีเมลไม่ถูกต้อง');
  process.exit(1);
}
if (!ROLES.includes(role)) {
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
