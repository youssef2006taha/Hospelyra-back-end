export const FEATURE_REGISTRY = Object.freeze({
  employeeManagement: Object.freeze({
    key: "employeeManagement",
    displayName: "Employee Management",
    description: "Create and manage hospital employees.",
  }),
  patientManagement: Object.freeze({
    key: "patientManagement",
    displayName: "Patient Management",
    description: "Create and manage hospital patients.",
  }),
  sessionManagement: Object.freeze({
    key: "sessionManagement",
    displayName: "Session Management",
    description: "Create and manage hospital sessions.",
  }),
});

export const registeredFeatureKeys = Object.freeze(
  Object.keys(FEATURE_REGISTRY)
);

export const getRegisteredFeature = (featureKey) => (
  FEATURE_REGISTRY[featureKey] || null
);

