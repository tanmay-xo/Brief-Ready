export interface PiiMaskResult {
  maskedText: string;
  emailCount: number;
  phoneCount: number;
  totalMasked: number;
}

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches international or local phone numbers (10+ digits with optional +, spaces, dashes, parens)
const PHONE_PATTERN =
  /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}\b/g;

export function maskEmailsAndPhones(rawText: string): PiiMaskResult {
  let emailCount = 0;
  let phoneCount = 0;

  const afterEmails = rawText.replace(EMAIL_PATTERN, () => {
    emailCount += 1;
    return "[EMAIL MASKED]";
  });

  const afterPhones = afterEmails.replace(PHONE_PATTERN, (match) => {
    const digitsOnly = match.replace(/\D/g, "");
    if (digitsOnly.length < 8 || digitsOnly.length > 15) {
      return match;
    }
    phoneCount += 1;
    return "[PHONE MASKED]";
  });

  return {
    maskedText: afterPhones,
    emailCount,
    phoneCount,
    totalMasked: emailCount + phoneCount,
  };
}
