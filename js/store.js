// Values remembered on the device. All bentoshu.github.io sites share one storage, hence the prefix.
export const store = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem(`kellerluft-${key}`));
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem(`kellerluft-${key}`, JSON.stringify(value));
    } catch {
      // Private mode or full storage: the app works without remembering.
    }
  },
};
