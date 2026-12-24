// VFDA's internal standard codes ("(VFDA-02)", "VFDA-04, VFDA-12") never show on a doctor's card.
export const noCodes = (t: string) =>
  t
    .replace(/\s*\((?:\s*VFDA-\d{2}\s*,?)+\)/g, "")
    .replace(/\s*\[(?:\s*VFDA-\d{2}\s*,?)+\]/g, "")
    .replace(/\bVFDA-\d{2}\b[,:]?\s*/g, "");
