import mongoose from "mongoose";
import Employee from "../models/Employee.model.js";
import Hospital from "../models/Hospital.model.js";
import Patient from "../models/Patient.model.js";
import Plan from "../models/Plan.model.js";
import Session from "../models/Session.model.js";
import Subscription from "../models/Subscription.model.js";
import { getValidActiveSubscription } from "./feature.service.js";
import AppError from "../utils/AppError.js";

const RECENT_LIMIT = 5;
const UPCOMING_LIMIT = 5;
const PENDING_HOSPITAL_LIMIT = 10;

const hospitalStatuses = ["pending", "approved", "rejected"];
const subscriptionStatuses = ["pending", "active", "expired", "cancelled"];
const sessionStatuses = ["requested", "approved", "rejected", "completed", "cancelled"];
const sessionTypes = ["online", "offline"];
const serviceTypes = ["consultation", "treatment", "followUp"];
const hospitalDashboardRoles = ["hospitalAccount", "admin", "supervisor"];
const featureKeys = ["employeeManagement", "patientManagement", "sessionManagement"];

const initializedCounts = (keys) => Object.fromEntries(keys.map((key) => [key, 0]));

const normalizeCounts = (rows, keys) => {
  const counts = initializedCounts(keys);
  for (const row of rows || []) {
    if (Object.hasOwn(counts, row._id)) {
      counts[row._id] = row.count;
    }
  }
  return counts;
};

const summaryFromRows = (rows) => rows?.[0] || {
  total: 0,
  active: 0,
  doctors: 0,
};

const recentPatientsPipeline = (hospitalId) => [
  { $match: { hospitalId } },
  {
    $facet: {
      total: [{ $count: "count" }],
      recent: [
        { $sort: { createdAt: -1 } },
        { $limit: RECENT_LIMIT },
        { $project: { _id: 1, name: 1, createdAt: 1 } },
      ],
    },
  },
];

const hospitalSessionsPipeline = (hospitalId, now) => [
  { $match: { hospitalId } },
  {
    $facet: {
      byStatus: [
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ],
      byType: [
        { $match: { type: { $in: sessionTypes } } },
        { $group: { _id: "$type", count: { $sum: 1 } } },
      ],
      byServiceType: [
        { $group: { _id: "$serviceType", count: { $sum: 1 } } },
      ],
      upcomingApproved: [
        { $match: { status: "approved", date: { $gt: now } } },
        { $sort: { date: 1 } },
        { $limit: UPCOMING_LIMIT },
        {
          $project: {
            _id: 1,
            date: 1,
            type: 1,
            serviceType: 1,
            status: 1,
          },
        },
      ],
      recent: [
        { $sort: { createdAt: -1 } },
        { $limit: RECENT_LIMIT },
        {
          $project: {
            _id: 1,
            date: 1,
            type: 1,
            serviceType: 1,
            status: 1,
            createdAt: 1,
          },
        },
      ],
    },
  },
];

const employeeSummaryPipeline = (hospitalId) => [
  { $match: { hospitalId } },
  {
    $group: {
      _id: null,
      total: { $sum: 1 },
      active: {
        $sum: { $cond: [{ $eq: ["$isActive", true] }, 1, 0] },
      },
      doctors: {
        $sum: { $cond: [{ $eq: ["$role", "doctor"] }, 1, 0] },
      },
    },
  },
];

const currentSubscriptionQuery = (hospitalId) => Subscription.findOne({ hospitalId })
  .populate({
    path: "planId",
    select: "_id name description duration durationUnit features isActive",
  })
  .sort({ createdAt: -1 })
  .select("status endDate planId createdAt");

const safeSubscription = (subscription, now, validityStatus) => {
  if (!subscription) {
    return { status: "none", plan: null, endDate: null };
  }

  const parsedEndDate = subscription.endDate == null
    ? null
    : new Date(subscription.endDate);
  const validEndDate = parsedEndDate && !Number.isNaN(parsedEndDate.getTime())
    ? parsedEndDate
    : null;
  let status = subscription.status;
  if (status === "active" && validityStatus === "not_started") {
    status = "not_started";
  }
  if (status === "active" && (!validEndDate || validEndDate <= now)) {
    status = "expired";
  }

  const plan = subscription.planId && typeof subscription.planId === "object"
    ? {
      _id: subscription.planId._id,
      name: subscription.planId.name,
      description: subscription.planId.description,
      duration: subscription.planId.duration,
      durationUnit: subscription.planId.durationUnit,
      features: subscription.planId.features || [],
      isActive: subscription.planId.isActive === true,
    }
    : null;

  return {
    status,
    plan,
    endDate: validEndDate,
  };
};

const requireHospitalDashboardContext = (account, hospital) => {
  if (
    !hospital
    || !hospital._id
    || hospital.status !== "approved"
    || !mongoose.isObjectIdOrHexString(hospital._id)
  ) {
    throw new AppError(403, "An approved hospital context is required");
  }

  if (account?.role === "hospitalAccount") {
    if (String(hospital.userId) !== String(account._id)) {
      throw new AppError(403, "Hospital dashboard access is not permitted");
    }
  } else if (
    !["admin", "supervisor"].includes(account?.role)
    || account.isActive !== true
    || String(account.hospitalId) !== String(hospital._id)
  ) {
    throw new AppError(403, "Hospital dashboard access is not permitted");
  }

  return hospital._id;
};

export const getHospitalDashboard = async (account, authenticatedHospital) => {
  const hospitalId = requireHospitalDashboardContext(account, authenticatedHospital);
  const now = new Date();

  const [featureResult, subscription] = await Promise.all([
    getValidActiveSubscription(hospitalId),
    currentSubscriptionQuery(hospitalId),
  ]);
  const enabledFeatures = featureResult.status === "active"
    ? featureResult.subscription.planId.features || []
    : [];
  const featureAccess = Object.fromEntries(
    featureKeys.map((key) => [key, enabledFeatures.includes(key)])
  );

  const [employeeRows, patientRows, sessionRows] = await Promise.all([
    featureAccess.employeeManagement
      ? Employee.aggregate(employeeSummaryPipeline(hospitalId))
      : null,
    featureAccess.patientManagement
      ? Patient.aggregate(recentPatientsPipeline(hospitalId))
      : null,
    featureAccess.sessionManagement
      ? Session.aggregate(hospitalSessionsPipeline(hospitalId, now))
      : null,
  ]);

  const employeeSummary = summaryFromRows(employeeRows);
  const patientData = patientRows?.[0] || { total: [], recent: [] };
  const sessionData = sessionRows?.[0] || {};

  return {
    featureAccess,
    employees: featureAccess.employeeManagement
      ? {
        total: employeeSummary.total,
        active: employeeSummary.active,
        doctors: employeeSummary.doctors,
      }
      : null,
    patients: featureAccess.patientManagement
      ? {
        total: patientData.total?.[0]?.count || 0,
        recent: (patientData.recent || []).map(({ _id, name, createdAt }) => ({
          _id,
          name,
          createdAt,
        })),
      }
      : null,
    sessions: featureAccess.sessionManagement
      ? {
        byStatus: normalizeCounts(sessionData.byStatus, sessionStatuses),
        byType: normalizeCounts(sessionData.byType, sessionTypes),
        byServiceType: normalizeCounts(sessionData.byServiceType, serviceTypes),
        upcomingApproved: (sessionData.upcomingApproved || []).map(
          ({ _id, date, type, serviceType, status }) => ({
            _id,
            date,
            type,
            serviceType,
            status,
          })
        ),
        recent: (sessionData.recent || []).map(
          ({ _id, date, type, serviceType, status, createdAt }) => ({
            _id,
            date,
            type,
            serviceType,
            status,
            createdAt,
          })
        ),
      }
      : null,
    subscription: safeSubscription(subscription, now, featureResult.status),
  };
};

const platformHospitalPipeline = () => [
  {
    $facet: {
      total: [{ $count: "count" }],
      byStatus: [
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ],
      pendingTotal: [
        { $match: { status: "pending" } },
        { $count: "count" },
      ],
      pendingApplications: [
        { $match: { status: "pending" } },
        { $sort: { createdAt: -1 } },
        { $limit: PENDING_HOSPITAL_LIMIT },
        { $project: { _id: 1, name: 1, hospitalCode: 1, createdAt: 1 } },
      ],
    },
  },
];

const platformSessionPipeline = () => [
  { $group: { _id: "$status", count: { $sum: 1 } } },
];

const platformSubscriptionPipeline = () => [
  { $group: { _id: "$status", count: { $sum: 1 } } },
];

export const getPlatformDashboard = async () => {
  const [
    hospitalRows,
    subscriptionRows,
    activePlans,
    totalPatients,
    totalEmployees,
    sessionRows,
  ] = await Promise.all([
    Hospital.aggregate(platformHospitalPipeline()),
    Subscription.aggregate(platformSubscriptionPipeline()),
    Plan.countDocuments({ isActive: true }),
    Patient.countDocuments({}),
    Employee.countDocuments({}),
    Session.aggregate(platformSessionPipeline()),
  ]);

  const hospitalData = hospitalRows?.[0] || {};
  return {
    hospitals: {
      total: hospitalData.total?.[0]?.count || 0,
      byStatus: normalizeCounts(hospitalData.byStatus, hospitalStatuses),
      pendingApplications: {
        total: hospitalData.pendingTotal?.[0]?.count || 0,
        items: (hospitalData.pendingApplications || []).map(
          ({ _id, name, hospitalCode, createdAt }) => ({
            _id,
            name,
            hospitalCode,
            createdAt,
          })
        ),
      },
    },
    subscriptions: {
      byStatus: normalizeCounts(subscriptionRows, subscriptionStatuses),
    },
    plans: {
      active: activePlans,
    },
    patients: {
      total: totalPatients,
    },
    employees: {
      total: totalEmployees,
    },
    sessions: {
      byStatus: normalizeCounts(sessionRows, sessionStatuses),
    },
  };
};
