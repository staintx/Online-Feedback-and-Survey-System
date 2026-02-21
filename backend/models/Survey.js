const mongoose = require("mongoose");

const questionSchema = new mongoose.Schema({
  questionText: {
    type: String,
    required: [true, "Question text is required"],
    trim: true,
    minlength: [3, "Question must be at least 3 characters"],
    maxlength: [500, "Question cannot exceed 500 characters"],
  },
  type: {
    type: String,
    enum: {
      values: ["multiple-choice", "checkbox", "text"],
      message: "{VALUE} is not a valid question type",
    },
    default: "multiple-choice",
  },
  options: {
    type: [String],
    validate: {
      validator: function (v) {
        // Options required for multiple-choice and checkbox types
        if (this.type === "text") return true;
        return v && v.length >= 2;
      },
      message: "At least 2 options are required for choice-based questions",
    },
  },
});

const surveySchema = new mongoose.Schema(
  {
    creator: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Survey creator is required"],
    },
    title: {
      type: String,
      required: [true, "Survey title is required"],
      trim: true,
      minlength: [3, "Title must be at least 3 characters"],
      maxlength: [200, "Title cannot exceed 200 characters"],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, "Description cannot exceed 1000 characters"],
    },
    isPublic: {
      type: Boolean,
      default: true,
    },
    acceptingResponses: {
      type: Boolean,
      default: true,
    },
    allowedUsers: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
    questions: {
      type: [questionSchema],
      validate: {
        validator: function (v) {
          return v && v.length >= 1;
        },
        message: "Survey must have at least 1 question",
      },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Survey", surveySchema);
