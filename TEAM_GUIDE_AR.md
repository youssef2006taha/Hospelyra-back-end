API Base URL: http://localhost:3000/api

## Authentication

Endpoint: POST /api/auth/platform/login

الستقبال: عام

Body:
{"email":"<email>","password":"<password>"}

Headers:
{"Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"token":"<JWT>","account":{"_id":"<id>","username":"<username>","email":"<email>","phone":"<phone>","role":"<role>","avatar":"<avatar>","isVerified":true,"isActive":true},"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"<status>","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/auth/platform/me

الستقبال: Bearer JWT — superAdmin أو platformAdmin أو hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"account":{"_id":"<id>","username":"<username>","email":"<email>","phone":"<phone>","role":"<role>","avatar":"<avatar>","isVerified":true,"isActive":true},"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"<status>","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/auth/employee/login

الستقبال: عام

Body:
{"hospitalCode":"<hospitalCode>","email":"<email>","password":"<password>"}

Headers:
{"Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"token":"<JWT>","account":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","hospitalId":"<id>","isActive":true},"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"approved","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/auth/employee/me

الستقبال: Bearer JWT — موظف نشط في مستشفى معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"employee":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","hospitalId":"<id>","isActive":true},"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"approved","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

## Hospital Onboarding

Endpoint: POST /api/hospitals/signup

الستقبال: عام

Body:
{"account":{"username":"<username>","email":"<email>","password":"<password>"},"hospital":{"name":"<name>","country":"<country>","city":"<city>","street":"<street>","phone":"<phone>","email":"<email>"},"manager":{"name":"<name>","email":"<email>","phone":"<phone>","nationalId":"<nationalId>"}}

Headers:
{"Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"account":{"_id":"<id>","username":"<username>","email":"<email>","role":"hospitalAccount","isVerified":false,"isActive":false},"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"pending","country":"<country>","city":"<city>"},"documentUploadToken":"<token>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/hospitals/pending

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"hospitals":[{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"pending","country":"<country>","city":"<city>","street":"<street>","phone":"<phone>","email":"<email>","accountEmail":"<email>","manager":{"name":"<name>","email":"<email>","phone":"<phone>","nationalId":"<nationalId>","identityDocument":"<documentReference>","ownershipDocuments":[]},"createdAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/hospitals/{id}/approve

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"approved","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/hospitals/{id}/reject

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"rejected","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/hospitals

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
{"name":"<name>","userId":"<id>","country":"<country>","city":"<city>","street":"<street>","phone":"<phone>","email":"<email>","manager":{"name":"<name>","email":"<email>","phone":"<phone>","nationalId":"<nationalId>","identityDocument":"<privateDocumentReference>","ownershipDocuments":["<privateDocumentReference>"]}}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"hospital":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"pending","country":"<country>","city":"<city>"}}}

error:
{"success":false,"message":"<message>"}

## Employee Management

Endpoint: POST /api/employees

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
{"name":"<name>","email":"<email>","password":"<password>","phone":"<phone>","role":"admin"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"employee":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","isActive":true,"hospitalId":"<id>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/employees

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"employees":[{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","isActive":true,"hospitalId":"<id>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/employees/{id}

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"employee":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","isActive":true,"hospitalId":"<id>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/employees/{id}

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
{"name":"<name>","email":"<email>","phone":"<phone>","role":"admin"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"employee":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","isActive":true,"hospitalId":"<id>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/employees/{id}/status

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
{"isActive":true}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"employee":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","role":"<role>","isActive":true,"hospitalId":"<id>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

## Patient Management

Endpoint: POST /api/patients

الستقبال: Bearer JWT — موظف مستشفى؛ guardianIdImage يظهر لـ admin أو supervisor

Body:
{"name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"male","guardianName":"<name>","guardianPhone":"<phone>","guardianRelationship":"<relationship>","address":"<address>"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"patient":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"<gender>","address":"<address>","avatar":"<avatar>","createdAt":"<date>","updatedAt":"<date>","guardianName":"<name>","guardianPhone":"<phone>","guardianRelationship":"<relationship>","guardianIdImage":"<documentReference>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/patients

الستقبال: Bearer JWT — موظف مستشفى؛ guardianIdImage يظهر لـ admin أو supervisor

Body:
لا يوجد

Query parameters: search, gender

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"patients":[{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"<gender>","address":"<address>","avatar":"<avatar>","createdAt":"<date>","updatedAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/patients/{id}

الستقبال: Bearer JWT — موظف مستشفى؛ guardianIdImage يظهر لـ admin أو supervisor

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"patient":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"<gender>","address":"<address>","avatar":"<avatar>","createdAt":"<date>","updatedAt":"<date>","guardianName":"<name>","guardianPhone":"<phone>","guardianRelationship":"<relationship>","guardianIdImage":"<documentReference>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/patients/{id}

الستقبال: Bearer JWT — موظف مستشفى؛ guardianIdImage يظهر لـ admin أو supervisor

Body:
{"name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"male","guardianName":"<name>","guardianPhone":"<phone>","guardianRelationship":"<relationship>","address":"<address>"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"patient":{"_id":"<id>","name":"<name>","email":"<email>","phone":"<phone>","dateOfBirth":"<date>","gender":"<gender>","address":"<address>","avatar":"<avatar>","createdAt":"<date>","updatedAt":"<date>","guardianName":"<name>","guardianPhone":"<phone>","guardianRelationship":"<relationship>","guardianIdImage":"<documentReference>"}}}

error:
{"success":false,"message":"<message>"}

## Sessions

Endpoint: POST /api/sessions

الستقبال: Bearer JWT — موظف مستشفى؛ medicalNotes مشمولة للـ admin أو supervisor أو doctor

Body:
{"patientId":"<id>","doctorId":"<id>","date":"<date-time>","type":"offline","serviceType":"consultation","meetingLink":"<url>","notes":"<notes>","medicalNotes":"<notes>"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":null,"createdBy":{"_id":"<id>","name":"<name>","role":"<role>"},"reviewedBy":null,"date":"<date-time>","type":"offline","serviceType":"consultation","status":"requested","meetingLink":null,"notes":"","medicalNotes":""}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/sessions

الستقبال: Bearer JWT — موظف مستشفى

Body:
لا يوجد

Query parameters: status, type, serviceType, patientId, doctorId, from, to

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"sessions":[{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":null,"createdBy":{"_id":"<id>","name":"<name>","role":"<role>"},"reviewedBy":null,"date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"<status>","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/sessions/{id}

الستقبال: Bearer JWT — موظف مستشفى؛ medicalNotes مشمولة للـ admin أو supervisor أو doctor

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":{"_id":"<id>","name":"<name>","role":"doctor"},"createdBy":null,"reviewedBy":null,"date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"<status>","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/sessions/{id}

الستقبال: Bearer JWT — موظف مستشفى؛ medicalNotes مشمولة للـ admin أو supervisor أو doctor

Body:
{"patientId":"<id>","doctorId":"<id>","date":"<date-time>","type":"online","serviceType":"consultation","meetingLink":"<url>","notes":"<notes>","medicalNotes":"<notes>"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":null,"createdBy":{"_id":"<id>","name":"<name>","role":"<role>"},"reviewedBy":null,"date":"<date-time>","type":"online","serviceType":"consultation","status":"requested","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/sessions/{id}/approve

الستقبال: Bearer JWT — admin أو supervisor؛ medicalNotes مشمولة للـ admin أو supervisor

Body:
{"doctorId":"<id>","date":"<date-time>","type":"offline"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":{"_id":"<id>","name":"<name>","role":"doctor"},"createdBy":null,"reviewedBy":{"_id":"<id>","name":"<name>","role":"<role>"},"date":"<date-time>","type":"offline","serviceType":"<serviceType>","status":"approved","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/sessions/{id}/reject

الستقبال: Bearer JWT — admin أو supervisor؛ medicalNotes مشمولة للـ admin أو supervisor

Body:
{}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":null,"createdBy":null,"reviewedBy":{"_id":"<id>","name":"<name>","role":"<role>"},"date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"rejected","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/sessions/{id}/complete

الستقبال: Bearer JWT — doctor المسندة إليه الجلسة أو admin أو supervisor؛ medicalNotes مشمولة للـ admin أو supervisor أو doctor

Body:
{}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":{"_id":"<id>","name":"<name>","role":"doctor"},"createdBy":null,"reviewedBy":null,"date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"completed","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/sessions/{id}/cancel

الستقبال: Bearer JWT — منشئ الجلسة أو doctor المسندة إليه أو admin أو supervisor؛ medicalNotes مشمولة للـ admin أو supervisor أو doctor

Body:
{}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"session":{"_id":"<id>","patient":{"_id":"<id>","name":"<name>","phone":"<phone>"},"doctor":null,"createdBy":null,"reviewedBy":null,"date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"cancelled","meetingLink":"<url>","notes":"<notes>","createdAt":"<date>","updatedAt":"<date>","medicalNotes":"<notes>"}}}

error:
{"success":false,"message":"<message>"}

## Plans & Subscriptions

Endpoint: GET /api/plans

الستقبال: عام

Body:
لا يوجد

Headers:
لا يوجد

ans:

success:
{"success":true,"data":{"plans":[{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/plans

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
{"name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"month","isFree":false,"features":["patientManagement"],"isActive":true}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"plan":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"month","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/plans/{id}

الستقبال: عام

Body:
لا يوجد

Headers:
لا يوجد

ans:

success:
{"success":true,"data":{"plan":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/plans/{id}

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
{"name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"month","isFree":false,"features":["patientManagement"],"isActive":true}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"plan":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"month","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: DELETE /api/plans/{id}

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"message":"Plan deleted"}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/plans/admin

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"plans":[{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/plans/admin/{id}

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"plan":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/plans/{id}/status

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
{"isActive":true}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"plan":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true,"createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/features

الستقبال: عام

Body:
لا يوجد

Headers:
لا يوجد

ans:

success:
{"success":true,"data":{"features":[{"key":"<key>","displayName":"<displayName>","description":"<description>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/subscriptions

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
{"planId":"<id>"}

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"application/json"}

ans:

success:
{"success":true,"data":{"subscription":{"_id":"<id>","hospitalId":"<id>","planId":"<id>","status":"active","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/subscriptions

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"subscriptions":[{"_id":"<id>","hospitalId":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"<status>"},"planId":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true},"status":"<status>","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/subscriptions/me

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"subscription":{"_id":"<id>","hospitalId":"<id>","planId":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true},"status":"<status>","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/subscriptions/{id}

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"subscription":{"_id":"<id>","hospitalId":{"_id":"<id>","name":"<name>","hospitalCode":"<code>","status":"<status>"},"planId":{"_id":"<id>","name":"<name>","description":"<description>","price":10,"duration":1,"durationUnit":"<durationUnit>","isFree":false,"features":["<feature>"],"isActive":true},"status":"<status>","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/subscriptions/{id}/activate

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"subscription":{"_id":"<id>","hospitalId":"<id>","planId":"<id>","status":"active","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

Endpoint: PATCH /api/subscriptions/{id}/cancel

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"subscription":{"_id":"<id>","hospitalId":"<id>","planId":"<id>","status":"cancelled","startDate":"<date>","endDate":"<date>","createdAt":"<date>","updatedAt":"<date>"}}}

error:
{"success":false,"message":"<message>"}

## Documents

Endpoint: POST /api/documents/applications/me/manager-identity

الستقبال: Bearer documentUploadToken

Body:
multipart/form-data: file

Headers:
{"Authorization":"Bearer <documentUploadToken>","Content-Type":"multipart/form-data; boundary=<generated>"}

ans:

success:
{"success":true,"data":{"documentUploaded":true}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/applications/me/manager-identity

الستقبال: Bearer documentUploadToken

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <documentUploadToken>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/documents/applications/me/ownership

الستقبال: Bearer documentUploadToken

Body:
multipart/form-data: files (متكرر، بحد أقصى 5)

Headers:
{"Authorization":"Bearer <documentUploadToken>","Content-Type":"multipart/form-data; boundary=<generated>"}

ans:

success:
{"success":true,"data":{"documentUploaded":true}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/applications/me/ownership/{index}

الستقبال: Bearer documentUploadToken

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <documentUploadToken>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/documents/hospitals/me/manager-identity

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
multipart/form-data: file

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"multipart/form-data; boundary=<generated>"}

ans:

success:
{"success":true,"data":{"documentReference":"<documentReference>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/hospitals/me/manager-identity

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/documents/hospitals/me/ownership

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
multipart/form-data: files (متكرر، بحد أقصى 5)

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"multipart/form-data; boundary=<generated>"}

ans:

success:
{"success":true,"data":{"documentReferences":["<documentReference>"]}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/hospitals/me/ownership/{index}

الستقبال: Bearer JWT — hospitalAccount معتمد

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/hospitals/{id}/manager-identity

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/hospitals/{id}/ownership/{index}

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: POST /api/documents/patients/{id}/guardian-identity

الستقبال: Bearer JWT — admin أو supervisor

Body:
multipart/form-data: file

Headers:
{"Authorization":"Bearer <JWT>","Content-Type":"multipart/form-data; boundary=<generated>"}

ans:

success:
{"success":true,"data":{"documentReference":"<documentReference>"}}

error:
{"success":false,"message":"<message>"}

Endpoint: GET /api/documents/patients/{id}/guardian-identity

الستقبال: Bearer JWT — admin أو supervisor

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"url":"<url>"}}

error:
{"success":false,"message":"<message>"}

## Hospital Dashboard

Endpoint: GET /api/dashboard/hospital

الستقبال: Bearer JWT — hospitalAccount معتمد أو employee admin أو supervisor

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"featureAccess":{"employeeManagement":true,"patientManagement":true,"sessionManagement":true},"employees":{"total":0,"active":0,"doctors":0},"patients":{"total":0,"recent":[{"_id":"<id>","name":"<name>","createdAt":"<date>"}]},"sessions":{"byStatus":{"requested":0,"approved":0,"rejected":0,"completed":0,"cancelled":0},"byType":{"online":0,"offline":0},"byServiceType":{"consultation":0,"treatment":0,"followUp":0},"upcomingApproved":[{"_id":"<id>","date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"<status>"}],"recent":[{"_id":"<id>","date":"<date-time>","type":"<type>","serviceType":"<serviceType>","status":"<status>","createdAt":"<date>"}]},"subscription":{"status":"<status>","plan":{"_id":"<id>","name":"<name>","description":"<description>","duration":1,"durationUnit":"<durationUnit>","features":["<feature>"],"isActive":true},"endDate":"<date>"}}}

error:
{"success":false,"message":"<message>"}

## Platform Dashboard

Endpoint: GET /api/dashboard/platform

الستقبال: Bearer JWT — superAdmin أو platformAdmin

Body:
لا يوجد

Headers:
{"Authorization":"Bearer <JWT>"}

ans:

success:
{"success":true,"data":{"hospitals":{"total":0,"byStatus":{"pending":0,"approved":0,"rejected":0},"pendingApplications":{"total":0,"items":[]}},"subscriptions":{"byStatus":{"pending":0,"active":0,"expired":0,"cancelled":0}},"plans":{"active":0},"patients":{"total":0},"employees":{"total":0},"sessions":{"byStatus":{"requested":0,"approved":0,"rejected":0,"completed":0,"cancelled":0}}}}

error:
{"success":false,"message":"<message>"}
