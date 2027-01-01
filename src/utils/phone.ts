import { Alert, Linking } from 'react-native';

/** Open the device dialer with the given phone number. */
export async function callPhoneNumber(phoneNumber?: string, label = 'contact') {
  const cleaned = phoneNumber?.replace(/[^\d+]/g, '').trim();
  if (!cleaned) {
    Alert.alert('Phone unavailable', `No phone number is available for this ${label}.`);
    return;
  }

  const url = `tel:${cleaned}`;
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Dialer unavailable', `Could not open the phone dialer for ${cleaned}.`);
  }
}
