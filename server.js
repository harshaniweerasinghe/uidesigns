const express = require("express");
const mongoose = require("mongoose");  
const { Schema, model } = mongoose;    

const app = express();
app.use(express.json());


const UserSchema = new Schema({
  name: String,
  email: String,
  bio: String
});
const User = model("users", UserSchema);

const CourseSchema = new Schema({
  title: String,
  instructorId: { type: Schema.Types.ObjectId, ref: "users" },
  price: Number,
  category: String
});
const Course = model("courses", CourseSchema);

const EnrollmentSchema = new Schema({
  studentId: { type: Schema.Types.ObjectId, ref: "users" },
  courseId: { type: Schema.Types.ObjectId, ref: "courses" },
  progress: Number,
  enrollmentDate: Date,
  rating: Number
});
const Enrollment = model("enrollments", EnrollmentSchema);

// MongoDB Connection
mongoose.connect("mongodb://127.0.0.1:27017/faceinstitute")
  .then(() => console.log("MongoDB Connected "))
  .catch(err => console.log(err));

// Test Route
app.get("/", (req, res) => {
  res.send("Instructor Insight Dashboard API Running 🚀");
});

// Instructor Summary API
app.get("/api/v1/analytics/instructor-summary/:instructorId", async (req, res) => {
  try {
    const instructorId = req.params.instructorId;

    const instructor = await User.findById(instructorId);
    if (!instructor) return res.status(404).json({ message: "Instructor not found" });

    const summary = await Course.aggregate([
      { $match: { instructorId: mongoose.Types.ObjectId(instructorId) } },
      { $lookup: { from: "enrollments", localField: "_id", foreignField: "courseId", as: "enrollments" } },
      { $addFields: {
          totalEnrollments: { $size: "$enrollments" },
          averageRating: { $avg: "$enrollments.rating" },
          totalRevenue: { $multiply: ["$price", { $size: "$enrollments" }] }
      }},
      { $facet: {
          topCourse: [
            { $sort: { totalEnrollments: -1 } },
            { $limit: 1 },
            { $project: { title: 1 } }
          ],
          revenueStats: [
            { $group: {
                _id: null,
                totalStudents: { $sum: "$totalEnrollments" },
                totalGross: { $sum: "$totalRevenue" },
                averageCourseRating: { $avg: "$averageRating" }
              }
            },
            { $addFields: {
                platformFee: { $multiply: ["$totalGross", 0.1] },
                netTakeHome: { $multiply: ["$totalGross", 0.9] }
            }}
          ]
      }}
    ]);

    const output = {
      instructorName: instructor.name,
      totalStudents: summary[0].revenueStats[0]?.totalStudents || 0,
      averageCourseRating: summary[0].revenueStats[0]?.averageCourseRating || 0,
      topPerformingCourse: summary[0].topCourse[0]?.title || null,
      revenue: {
        totalGross: summary[0].revenueStats[0]?.totalGross || 0,
        platformFee: summary[0].revenueStats[0]?.platformFee || 0,
        netTakeHome: summary[0].revenueStats[0]?.netTakeHome || 0
      }
    };

    res.json(output);

  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server Error", error: error.message });
  }
});

// Start Server
app.listen(5000, () => {
  console.log("Server running on port 5000");
});