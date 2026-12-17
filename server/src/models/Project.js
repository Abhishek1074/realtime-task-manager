import mongoose from "mongoose";

export const ROLES = ["owner", "editor", "viewer"];

const memberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ROLES, default: "editor" },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", maxlength: 500 },
    members: [memberSchema],
  },
  { timestamps: true }
);

projectSchema.index({ "members.user": 1 });

projectSchema.methods.roleOf = function (userId) {
  const m = this.members.find((m) => String(m.user._id ?? m.user) === String(userId));
  return m?.role ?? null;
};

export default mongoose.model("Project", projectSchema);
