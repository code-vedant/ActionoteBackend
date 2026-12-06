import dotenv from "dotenv";

dotenv.config({ path: "./.env" });

const [{ default: connectDB }, { app }] = await Promise.all([
  import("./db/index.db.js"),
  import("./app.js"),
]);

try {
  await connectDB();

  const port = Number(process.env.PORT) || 8000;
  app.listen(port, () => {
    console.log(`ActionNote API is running on port ${port}`);
  });
} catch (error) {
  console.error("Failed to start ActionNote API:", error);
  process.exit(1);
}
