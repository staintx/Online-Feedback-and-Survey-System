const router = require("express").Router();
const verify = require("./verifyToken");
const Survey = require("../models/Survey");
const Response = require("../models/Response");
const surveyController = require("../controller/surveyController");

// @route   GET /api/surveys/public/:id
// @desc    Get a public survey (no authentication required)
// @access  Public
router.get("/public/:id", async (req, res) => {
  try {
    const survey = await Survey.findById(req.params.id)
      .populate("creator", "username")
      .lean();

    if (!survey) {
      return res.status(404).json({
        error: "Survey not found",
        message: "The survey you're looking for doesn't exist",
      });
    }

    if (!survey.isPublic) {
      return res.status(403).json({
        error: "Access denied",
        message: "This survey is private and requires authentication",
      });
    }

    if (!survey.acceptingResponses) {
      return res.status(403).json({
        error: "Survey closed",
        message: "This survey is no longer accepting responses",
      });
    }

    res.json({
      success: true,
      survey: survey,
    });
  } catch (err) {
    console.error("Public survey fetch error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to load survey. Please try again later.",
    });
  }
});

// @route   POST /api/surveys/public/answer
// @desc    Submit a survey response anonymously (no authentication required)
// @access  Public
router.post("/public/answer", async (req, res) => {
  try {
    const { surveyId, responses } = req.body;

    // Validation
    if (!surveyId || !responses || responses.length === 0) {
      return res.status(400).json({
        error: "Validation failed",
        message: "Survey ID and responses are required",
      });
    }

    // Check if survey exists and is public
    const survey = await Survey.findById(surveyId);
    if (!survey) {
      return res.status(404).json({
        error: "Survey not found",
        message: "The survey you're trying to submit doesn't exist",
      });
    }

    if (!survey.isPublic) {
      return res.status(403).json({
        error: "Access denied",
        message: "This survey requires authentication",
      });
    }

    if (!survey.acceptingResponses) {
      return res.status(403).json({
        error: "Survey closed",
        message: "This survey is no longer accepting responses",
      });
    }

    // Create anonymous response (no user field)
    const newResponse = new Response({
      surveyId,
      responses: responses.map((r) => ({
        questionIndex: Number(r.questionIndex),
        selectedOption: r.selectedOption,
      })),
    });

    await newResponse.save();

    // Increment response count
    await Survey.findByIdAndUpdate(surveyId, {
      $inc: { totalResponses: 1 },
    });

    res.status(201).json({
      success: true,
      message: "Survey submitted successfully! Thank you for your response.",
    });
  } catch (err) {
    console.error("Public survey submission error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Failed to save response. Please try again later.",
    });
  }
});

// @route   POST /api/surveys/create
// @desc    Create a new survey
// @access  Private (requires authentication)
router.post("/create", verify, async (req, res) => {
  try {
    const { title, description, questions, isPublic, acceptingResponses } =
      req.body;

    // Validation
    if (!title || !questions || questions.length === 0) {
      return res.status(400).json({
        error: "Validation failed",
        message: "Title and at least one question are required",
      });
    }

    const newSurvey = new Survey({
      creator: req.user._id,
      title,
      description,
      questions,
      isPublic: isPublic !== undefined ? isPublic : true,
      acceptingResponses:
        acceptingResponses !== undefined ? acceptingResponses : true,
    });

    const savedSurvey = await newSurvey.save();
    
    res.status(201).json({
      success: true,
      message: "Survey created successfully",
      survey: savedSurvey,
    });
  } catch (err) {
    console.error("Create Error:", err);
    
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
      message: "Unable to create survey. Please try again later.",
    });
  }
});

// @route   GET /api/surveys/:id/analytics
// @desc    Get survey analytics (summary and individual responses)
// @access  Private (creator only)
router.get("/:id/analytics", verify, surveyController.getSurveyAnalytics);

// @route   POST /api/surveys/answer
// @desc    Submit a survey response
// @access  Private (authenticated users)
router.post("/answer", verify, surveyController.submitAnswer);

// @route   GET /api/surveys/dashboard
// @desc    Get user's dashboard data (surveys created by user and available surveys to take)
// @access  Private
router.get("/dashboard", verify, async (req, res) => {
  try {
    const userId = req.user._id;

    const exploreSurveys = await Survey.find({ creator: { $ne: userId } })
      .populate("creator", "username")
      .populate("allowedUsers", "username email")
      .lean();
    const mySurveys = await Survey.find({ creator: userId })
      .populate("allowedUsers", "username email")
      .lean();

    const userResponses = await Response.find({ user: userId }, "surveyId");
    const respondedSurveyIds = userResponses.map((r) => r.surveyId.toString());

    // Filter explore surveys based on access permissions
    const accessibleSurveys = exploreSurveys.filter((s) => {
      // Public surveys are always accessible
      if (s.isPublic) return true;
      
      // Private surveys: check if user is in allowedUsers
      if (!s.isPublic && s.allowedUsers && s.allowedUsers.length > 0) {
        return s.allowedUsers.some(
          (u) => u._id.toString() === userId.toString()
        );
      }
      
      // Private surveys without allowedUsers are not accessible
      return false;
    });

    const exploreWithStatus = accessibleSurveys.map((s) => ({
      ...s,
      hasResponded: respondedSurveyIds.includes(s._id.toString()),
    }));

    res.json({ explore: exploreWithStatus, mySurveys });
  } catch (err) {
    console.error("Dashboard error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to load dashboard data. Please try again later.",
    });
  }
});

// @route   DELETE /api/surveys/:id
// @desc    Delete a survey and all its responses
// @access  Private (creator only)
router.delete("/:id", verify, async (req, res) => {
  try {
    const survey = await Survey.findById(req.params.id);
    
    if (!survey) {
      return res.status(404).json({
        error: "Survey not found",
        message: "The survey you're trying to delete doesn't exist",
      });
    }

    if (survey.creator.toString() !== req.user._id) {
      return res.status(403).json({
        error: "Forbidden",
        message: "You don't have permission to delete this survey",
      });
    }

    await Survey.findByIdAndDelete(req.params.id);
    await Response.deleteMany({ surveyId: req.params.id });
    
    res.status(200).json({
      success: true,
      message: "Survey and all responses deleted successfully",
    });
  } catch (err) {
    console.error("Delete error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to delete survey. Please try again later.",
    });
  }
});

// @route   PUT /api/surveys/:id
// @desc    Update a survey
// @access  Private (creator only)
router.put("/:id", verify, async (req, res) => {
  try {
    const survey = await Survey.findById(req.params.id);
    
    if (!survey) {
      return res.status(404).json({
        error: "Survey not found",
      });
    }

    if (survey.creator.toString() !== req.user._id) {
      return res.status(403).json({
        error: "Forbidden",
        message: "You don't have permission to update this survey",
      });
    }

    const updated = await Survey.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true, // Run mongoose validators on update
    });

    res.status(200).json({
      success: true,
      message: "Survey updated successfully",
      survey: updated,
    });
  } catch (err) {
    console.error("Update error:", err);
    
    if (err.name === "ValidationError") {
      const errors = Object.values(err.errors).map((e) => e.message);
      return res.status(400).json({
        error: "Validation failed",
        details: errors,
      });
    }

    res.status(500).json({
      error: "Server error",
      message: "Unable to update survey. Please try again later.",
    });
  }
});

// @route   POST /api/surveys/:id/share
// @desc    Share a private survey with specific users
// @access  Private (creator only)
router.post("/:id/share", verify, async (req, res) => {
  try {
    const { userIds } = req.body;

    if (!userIds || !Array.isArray(userIds)) {
      return res.status(400).json({
        error: "Validation failed",
        message: "userIds must be an array",
      });
    }

    const survey = await Survey.findById(req.params.id);

    if (!survey) {
      return res.status(404).json({
        error: "Survey not found",
      });
    }

    if (survey.creator.toString() !== req.user._id) {
      return res.status(403).json({
        error: "Forbidden",
        message: "You don't have permission to share this survey",
      });
    }

    // Update allowed users
    survey.allowedUsers = userIds;
    await survey.save();

    res.json({
      success: true,
      message: `Survey shared with ${userIds.length} user(s)`,
      allowedUsers: survey.allowedUsers,
    });
  } catch (err) {
    console.error("Share error:", err);
    res.status(500).json({
      error: "Server error",
      message: "Unable to share survey. Please try again later.",
    });
  }
});

module.exports = router;
