const router = require("express").Router();
const User = require("../models/Users");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const verify = require("./verifyToken");

// @route   POST /api/user/register
// @desc    Register a new user
// @access  Public
router.post("/register", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    // Validation
    if (!username || !email || !password) {
      return res.status(400).json({
        error: "All fields are required",
        details: {
          username: !username ? "Username is required" : null,
          email: !email ? "Email is required" : null,
          password: !password ? "Password is required" : null,
        },
      });
    }

    // Check if user exists
    const emailExist = await User.findOne({ email });
    if (emailExist) {
      return res.status(409).json({
        error: "Email already registered",
        message: "Please use a different email or login",
      });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create user
    const user = new User({
      username,
      email,
      password: hashedPassword,
    });

    await user.save();
    
    res.status(201).json({
      success: true,
      message: "User registered successfully",
      username: user.username,
    });
  } catch (err) {
    console.error("Registration error:", err);
    
    // Handle mongoose validation errors
    if (err.name === "ValidationError") {
      const errors = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({
        error: "Validation failed",
        details: errors,
      });
    }

    res.status(500).json({
      error: "Server error",
      message: "Unable to register user. Please try again later.",
    });
  }
});

// @route   POST /api/user/login
// @desc    Authenticate user and return token
// @access  Public
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({
        error: "Email and password are required",
      });
    }

    // Check if user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({
        error: "Invalid credentials",
        message: "Email or password is incorrect",
      });
    }

    // Validate password
    const validPass = await bcrypt.compare(password, user.password);
    if (!validPass) {
      return res.status(401).json({
        error: "Invalid credentials",
        message: "Email or password is incorrect",
      });
    }

    // Create and assign token
    const token = jwt.sign({ _id: user._id }, process.env.TOKEN_SECRET, {
      expiresIn: "7d",
    });

    res.status(200).json({
      success: true,
      token,
      username: user.username,
      message: "Login successful",
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to login. Please try again later.",
    });
  }
});

// @route   GET /api/user/all
// @desc    Get all registered users (for sharing surveys)
// @access  Private
router.get("/all", verify, async (req, res) => {
  try {
    const users = await User.find({}, "username email _id")
      .sort({ username: 1 })
      .lean();
    
    // Exclude the current user from the list
    const filteredUsers = users.filter(
      u => u._id.toString() !== req.user._id.toString()
    );
    
    res.json({
      success: true,
      users: filteredUsers,
    });
  } catch (err) {
    console.error("Fetch users error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to fetch users.",
    });
  }
});

module.exports = router;
