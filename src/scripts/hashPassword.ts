import bcrypt from "bcryptjs";

const rawPassword = process.argv[2];

if (!rawPassword) {
  console.error("Penggunaan: npm run hash -- <password>");
  process.exit(1);
}

if (rawPassword.length < 6) {
  console.error("Password minimal 6 karakter.");
  process.exit(1);
}

const hash = bcrypt.hashSync(rawPassword, 10);
console.log(hash);

