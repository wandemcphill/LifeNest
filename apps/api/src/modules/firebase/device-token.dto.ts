export class RegisterDeviceDto {
  deviceToken: string;
  platform: 'ios' | 'android' | 'web';
  appVersion?: string;
}

export class UnregisterDeviceDto {
  deviceToken: string;
}

export class RefreshDeviceDto {
  deviceToken: string;
  platform?: 'ios' | 'android' | 'web';
  appVersion?: string;
}
