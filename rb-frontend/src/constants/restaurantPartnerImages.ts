export const PARTNER_CUISINES = [
  'North Indian',
  'Chinese',
  'Fast Food',
  'South Indian',
  'Biryani',
  'Pizza',
  'Italian',
  'Continental',
  'Cafe',
  'Bakery',
  'Street Food',
  'Other',
] as const;

export const PARTNER_STEPS = [
  { id: 1, icon: '🍽', title: 'Restaurant Information', subtitle: 'Name, owner & location' },
  { id: 2, icon: '📋', title: 'Menu and Operational Details', subtitle: 'Photos, menu & timings' },
  { id: 3, icon: '📄', title: 'Restaurant Documents', subtitle: 'Compliance & bank details' },
] as const;

export const TOTAL_REGISTER_STEPS = PARTNER_STEPS.length;

export const REQUIRED_DOCS_LIST = [
  {
    id: 'aadhar',
    icon: '🪪',
    title: 'Aadhaar Card',
    hint: '12-digit number & scanned copy',
  },
  {
    id: 'fssai',
    icon: '🛡️',
    title: 'FSSAI License',
    hint: 'Optional — valid 14-digit food license',
  },
  {
    id: 'pan',
    icon: '🪪',
    title: 'PAN Card',
    hint: 'Owner PAN & scanned copy',
  },
  {
    id: 'bank',
    icon: '🏦',
    title: 'Bank Details',
    hint: 'Account info + cancelled cheque',
  },
  {
    id: 'menu',
    icon: '📸',
    title: 'Menu Images',
    hint: 'Upload in Menu step',
  },
] as const;
