type NativeFormDataFile = {
  uri: string;
  name: string;
  type: string;
};

declare global {
  interface FormData {
    append(name: string, value: NativeFormDataFile): void;
  }
}

export {};
