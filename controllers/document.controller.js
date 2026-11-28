import {
  getHospitalPrivateDocument,
  getPatientPrivateDocument,
  uploadHospitalApplicationManagerIdentity,
  uploadHospitalApplicationOwnershipDocuments,
  uploadHospitalManagerIdentity,
  uploadHospitalOwnershipDocuments,
  uploadPatientGuardianIdentity,
} from "../services/document.service.js";

const sendDocumentResult = (response, result) => response.status(200).json({
  success: true,
  data: result,
});

export const uploadHospitalManagerIdentityController = async (request, response, next) => {
  try {
    const hospital = await uploadHospitalManagerIdentity(
      request.authenticatedHospital,
      request.authenticatedAccount,
      request.file
    );
    return sendDocumentResult(response, {
      documentReference: hospital.manager.identityDocument,
    });
  } catch (error) {
    return next(error);
  }
};

export const uploadHospitalOwnershipDocumentsController = async (request, response, next) => {
  try {
    const hospital = await uploadHospitalOwnershipDocuments(
      request.authenticatedHospital,
      request.authenticatedAccount,
      request.files
    );
    return sendDocumentResult(response, {
      documentReferences: hospital.manager.ownershipDocuments,
    });
  } catch (error) {
    return next(error);
  }
};

export const uploadHospitalApplicationManagerIdentityController = async (request, response, next) => {
  try {
    await uploadHospitalApplicationManagerIdentity(
      request.authenticatedHospital,
      request.authenticatedAccount,
      request.file
    );
    return sendDocumentResult(response, { documentUploaded: true });
  } catch (error) {
    return next(error);
  }
};

export const uploadHospitalApplicationOwnershipDocumentsController = async (request, response, next) => {
  try {
    await uploadHospitalApplicationOwnershipDocuments(
      request.authenticatedHospital,
      request.authenticatedAccount,
      request.files
    );
    return sendDocumentResult(response, { documentUploaded: true });
  } catch (error) {
    return next(error);
  }
};

export const uploadPatientGuardianIdentityController = async (request, response, next) => {
  try {
    const patient = await uploadPatientGuardianIdentity(
      request.params.id,
      request.authenticatedAccount,
      request.file
    );
    return sendDocumentResult(response, {
      documentReference: patient.guardianIdImage,
    });
  } catch (error) {
    return next(error);
  }
};

export const getHospitalPrivateDocumentController = async (request, response, next) => {
  try {
    const index = request.params.index === undefined ? undefined : Number(request.params.index);
    const result = await getHospitalPrivateDocument(
      request.params.id,
      request.params.documentType,
      index,
      request.authenticatedAccount,
      request.authenticatedHospital
    );
    return sendDocumentResult(response, result);
  } catch (error) {
    return next(error);
  }
};

export const getPatientPrivateDocumentController = async (request, response, next) => {
  try {
    const result = await getPatientPrivateDocument(
      request.params.id,
      request.authenticatedAccount
    );
    return sendDocumentResult(response, result);
  } catch (error) {
    return next(error);
  }
};
