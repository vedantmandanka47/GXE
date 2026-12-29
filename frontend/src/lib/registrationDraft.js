export function registrationDraft(formData) {
  const payload = {
    name: formData.name,
    email: formData.email,
    mobileNumber: formData.mobileNumber,
    college: formData.collegeName,
    university: formData.universityName,
    branch: formData.branchName,
    enrollmentNumber: formData.enrollmentNumber,
    state: formData.state,
    city: formData.city
  };

  // Omit an undecided role so a partial save cannot erase an existing team.
  if (formData.teamRole === 'LEADER' || formData.teamRole === 'MEMBER') {
    payload.teamRole = formData.teamRole;
    payload.teamName = formData.teamRole === 'LEADER' ? formData.teamName : '';
    payload.teamCode = formData.teamRole === 'MEMBER' ? formData.teamCode : '';
  }
  return payload;
}
