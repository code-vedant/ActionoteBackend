import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/user.models.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import jwt from "jsonwebtoken";
import { generateAccessAndRefreshToken } from "../utils/token.js";
import { OAuth2Client } from "google-auth-library";

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const isProduction = process.env.NODE_ENV === "production";

const authCookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? "none" : "lax",
  path: "/",
};

const normalizeEmail = (email) => email?.trim().toLowerCase();

const registerUser = asyncHandler(async (req, res) => {
  const { fullName, password } = req.body;
  const email = normalizeEmail(req.body.email);

  if (!fullName?.trim() || !email || !password) {
    throw new ApiError(400, "Full name, email, and password are required");
  }

  if (password.length < 8) {
    throw new ApiError(400, "Password must be at least 8 characters long");
  }

  const existedUser = await User.findOne({ email });

  if (existedUser) {
    throw new ApiError(409, "Email already exists");
  }

  let avatar = "";
  if (req.files && Array.isArray(req.files.avatar) && req.files.avatar.length > 0) {
    const avatarBuffer = req.files.avatar[0].buffer;
    avatar = await uploadOnCloudinary(avatarBuffer, `avatar_${email}`);
  }

  const user = await User.create({
    fullName,
    avatar: avatar ? avatar.url : "",
    email,
    password,
  });

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user._id);

  const createdUser = await User.findById(user._id).select("-password -refreshToken");

  if (!createdUser) {
    throw new ApiError(500, "User creation failed");
  }

  const options = authCookieOptions;

  return res
    .status(201)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(201, { user: createdUser }, "User registered successfully")
    );
});

const loginUser = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const { password } = req.body;

  if (!email || !password) {
    throw new ApiError(400, "Email and password are required");
  }

  const user = await User.findOne({ email });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const isPasswordValid = await user.isPasswordCorrect(password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid password");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user._id);

  const loggedInUser = await User.findById(user._id).select("-password -refreshToken");

  const options = authCookieOptions;

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(new ApiResponse(200, { user: loggedInUser }, "User logged in successfully"));
});

const logoutUser = asyncHandler(async (req, res) => {
  if (!req.user || !req.user._id) {
    throw new ApiError(401, "Unauthorized request");
  }

  await User.findByIdAndUpdate(req.user._id, { $set: { refreshToken: undefined } }, { new: true });

  const options = authCookieOptions;

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, "User logged out successfully"));
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken || req.body.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, "Unauthorized request");
  }

  try {
    const decodedToken = jwt.verify(incomingRefreshToken, process.env.REFRESH_TOKEN_SECRET);
    const user = await User.findById(decodedToken._id);

    if (!user || !user.refreshToken || incomingRefreshToken !== user.refreshToken) {
      throw new ApiError(401, "Invalid or expired refresh token");
    }

    const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user._id);

    const options = authCookieOptions;

    return res
      .status(200)
      .cookie("accessToken", accessToken, options)
      .cookie("refreshToken", refreshToken, options)
      .json(new ApiResponse(200, {}, "Access token refreshed"));
  } catch (error) {
    console.error(error);
    throw new ApiError(401, error?.message || "Invalid refresh token");
  }
});


const googleLogin = asyncHandler(async (req, res) => {
  const { token } = req.body;

  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });


    if (!ticket) {
      throw new ApiError(401, "Invalid Google token");
    }

    const { name, email: googleEmail, picture, email_verified: emailVerified } = ticket.getPayload();

    if (!googleEmail || !emailVerified) {
      throw new ApiError(401, "Google account email is not verified");
    }

    const email = normalizeEmail(googleEmail);
    let user = await User.findOne({ email });

    if (!user) {
      user = await User.create({ fullName: name, email, avatar: picture });
    }

    const { accessToken, refreshToken } = await generateAccessAndRefreshToken(user._id);

    const options = authCookieOptions;

    const safeUser = await User.findById(user._id).select("-password -refreshToken");

    return res
      .status(200)
      .cookie("accessToken", accessToken, options)
      .cookie("refreshToken", refreshToken, options)
      .json(new ApiResponse(200, { user: safeUser }, "Google login successful"));
  } catch (error) {
    console.error(error);
    throw new ApiError(401, "Google login failed");
  }
});

const changeCurrentPassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body;

  if (!oldPassword || !newPassword || newPassword.length < 8) {
    throw new ApiError(400, "Current password and a new password of at least 8 characters are required");
  }

  const user = await User.findById(req.user._id);
  if (!user?.password) {
    throw new ApiError(400, "This account does not have a password. Use your sign-in provider.");
  }

  const isPasswordCorrect = await user.isPasswordCorrect(oldPassword);
  if (!isPasswordCorrect) {
    throw new ApiError(400, "Invalid current password");
  }

  user.password = newPassword;
  user.refreshToken = undefined;
  await user.save();

  return res
    .status(200)
    .clearCookie("accessToken", authCookieOptions)
    .clearCookie("refreshToken", authCookieOptions)
    .json(new ApiResponse(200, {}, "Password changed. Please sign in again."));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select("-password -refreshToken");

  return res.status(200).json(new ApiResponse(200, user, "Current user fetched successfully"));
});

const updateAccountsDetails = asyncHandler(async (req, res) => {
  const { fullName } = req.body;
  const email = normalizeEmail(req.body.email);

  if (!fullName?.trim() || !email) {
    throw new ApiError(400, "Full name and email are required");
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $set: { fullName: fullName.trim(), email } },
    { new: true, runValidators: true }
  ).select("-password -refreshToken");

  return res.status(200).json(new ApiResponse(200, user, "Account details updated successfully"));
});

const updateUserAvatar = asyncHandler(async (req, res) => {
  if (!req.file || !req.file.buffer) {
    throw new ApiError(400, "Avatar is required");
  }

  const avatarBuffer = req.file.buffer;
  const avatar = await uploadOnCloudinary(avatarBuffer, `avatar_${req.user._id}`);

  if (!avatar?.url) {
    throw new ApiError(400, "Error while uploading avatar");
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { avatar: avatar.url },
    { new: true }
  ).select("-password -refreshToken");

  return res.status(200).json(new ApiResponse(200, user, "Avatar updated successfully"));
});

const getUserById = asyncHandler(async (req, res) => {
  const { id: userId } = req.params;

  if (!userId) {
    throw new ApiError(400, "userId is required");
  }

  const user = await User.findById(userId).select("-password -refreshToken");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return res.status(200).json(new ApiResponse(200, user, "User fetched successfully"));
});

export {
  registerUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  googleLogin,
  changeCurrentPassword,
  getCurrentUser,
  updateAccountsDetails,
  updateUserAvatar,
  getUserById,
};
