require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

/* =========================
   DATABASE CONNECTION
========================= */
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch(err => console.error("MongoDB Error:", err));

/* =========================
   MODELS
========================= */

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true },
  passwordHash: String
}, { timestamps: true });

const interviewSchema = new mongoose.Schema({
  roundName: String,
  dateTime: Date,
  mode: String,
  locationLink: String
}, { _id: true });

const taskSchema = new mongoose.Schema({
  title: String,
  dueDate: Date,
  done: { type: Boolean, default: false }
}, { _id: true });

const applicationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  company: String,
  role: String,
  status: {
    type: String,
    enum: ["Draft", "Applied", "Interviewing", "Offer", "Rejected", "Accepted"],
    default: "Draft"
  },
  appliedDate: Date,
  notes: String,
  interviews: [interviewSchema],
  tasks: [taskSchema]
}, { timestamps: true });

const User = mongoose.model("User", userSchema);
const Application = mongoose.model("Application", applicationSchema);

/* =========================
   AUTH MIDDLEWARE
========================= */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7)
    : null;

  if (!token) return res.status(401).json({ error: "No token provided" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

/* =========================
   ROUTES
========================= */

// Health check
app.get("/health", (req, res) => {
  res.json({ ok: true });
});

/* ===== AUTH ===== */

// Register
app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findOne({ email });
    if (existing) return res.status(400).json({ error: "Email already exists" });

    const hash = await bcrypt.hash(password, 10);

    const user = await User.create({
      name,
      email,
      passwordHash: hash
    });

    res.json({ message: "User registered" });
  } catch (err) {
    res.status(500).json({ error: "Registration failed" });
  }
});

// Login
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.status(400).json({ error: "Invalid credentials" });

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) return res.status(400).json({ error: "Invalid credentials" });

    const token = jwt.sign(
      { userId: user._id },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({ token });
  } catch {
    res.status(500).json({ error: "Login failed" });
  }
});

/* ===== APPLICATIONS ===== */

// Create
app.post("/api/applications", requireAuth, async (req, res) => {
  const { company, role, status } = req.body;

  const appDoc = await Application.create({
    userId: req.userId,
    company,
    role,
    status
  });

  res.json(appDoc);
});

// List
app.get("/api/applications", requireAuth, async (req, res) => {
  const apps = await Application.find({ userId: req.userId });
  res.json(apps);
});

// Update
app.put("/api/applications/:id", requireAuth, async (req, res) => {
  const updated = await Application.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    req.body,
    { new: true }
  );

  res.json(updated);
});

// Delete
app.delete("/api/applications/:id", requireAuth, async (req, res) => {
  await Application.findOneAndDelete({
    _id: req.params.id,
    userId: req.userId
  });

  res.json({ message: "Deleted" });
});

// Add interview
app.post("/api/applications/:id/interviews", requireAuth, async (req, res) => {
  const appDoc = await Application.findOne({
    _id: req.params.id,
    userId: req.userId
  });

  appDoc.interviews.push(req.body);
  await appDoc.save();

  res.json(appDoc);
});

// Add task
app.post("/api/applications/:id/tasks", requireAuth, async (req, res) => {
  const appDoc = await Application.findOne({
    _id: req.params.id,
    userId: req.userId
  });

  appDoc.tasks.push(req.body);
  await appDoc.save();

  res.json(appDoc);
});

// Toggle task
app.patch("/api/applications/:id/tasks/:taskId", requireAuth, async (req, res) => {
  const appDoc = await Application.findOne({
    _id: req.params.id,
    userId: req.userId
  });

  const task = appDoc.tasks.id(req.params.taskId);
  task.done = !task.done;

  await appDoc.save();
  res.json(appDoc);
});

/* =========================
   START SERVER
========================= */
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
