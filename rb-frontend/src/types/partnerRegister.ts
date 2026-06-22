export type PartnerRegisterState = {
  currentScreen: number;
  emailPhase: 'email' | 'otp';
  addressPhase: 'pincode' | 'address';
  phone: string;
  email: string;
  otp: string;
  emailVerified: boolean;
  accessToken: string;
  refreshToken: string;
  ownerName: string;
  restaurantName: string;
  outletType: '' | 'pure_veg' | 'non_veg' | 'both';
  cuisines: string[];
  services: string[];
  pincode: string;
  city: string;
  state: string;
  locality: string;
  streetAddress: string;
  fssaiNumber: string;
  files: {
    fssai: File | null;
    pan: File | null;
    cheque: File | null;
  };
  panNumber: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  bankName: string;
  accountType: '' | 'current' | 'savings';
  termsAgreed: boolean;
  submitting: boolean;
  submitError: string;
};

export const TOTAL_REGISTER_SCREENS = 13;

export const initialPartnerRegisterState = (): PartnerRegisterState => ({
  currentScreen: 1,
  emailPhase: 'email',
  addressPhase: 'pincode',
  phone: '',
  email: '',
  otp: '',
  emailVerified: false,
  accessToken: '',
  refreshToken: '',
  ownerName: '',
  restaurantName: '',
  outletType: '',
  cuisines: [],
  services: [],
  pincode: '',
  city: '',
  state: '',
  locality: '',
  streetAddress: '',
  fssaiNumber: '',
  files: { fssai: null, pan: null, cheque: null },
  panNumber: '',
  accountHolderName: '',
  accountNumber: '',
  ifscCode: '',
  bankName: '',
  accountType: '',
  termsAgreed: false,
  submitting: false,
  submitError: '',
});

export type PartnerRegisterAction =
  | { type: 'PATCH'; patch: Partial<PartnerRegisterState> }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'GO_TO'; screen: number };

export const partnerRegisterReducer = (
  state: PartnerRegisterState,
  action: PartnerRegisterAction,
): PartnerRegisterState => {
  switch (action.type) {
    case 'PATCH':
      return { ...state, ...action.patch };
    case 'NEXT':
      return { ...state, currentScreen: Math.min(TOTAL_REGISTER_SCREENS, state.currentScreen + 1) };
    case 'BACK': {
      if (state.currentScreen === 2 && state.emailPhase === 'otp') {
        return { ...state, emailPhase: 'email' };
      }
      if (state.currentScreen === 8 && state.addressPhase === 'address') {
        return { ...state, addressPhase: 'pincode' };
      }
      return { ...state, currentScreen: Math.max(1, state.currentScreen - 1) };
    }
    case 'GO_TO':
      return {
        ...state,
        currentScreen: action.screen,
        ...(action.screen === 2 ? { emailPhase: 'email' as const } : {}),
        ...(action.screen === 8 ? { addressPhase: 'pincode' as const } : {}),
      };
    default:
      return state;
  }
};
