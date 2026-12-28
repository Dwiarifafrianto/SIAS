export type ReportModule = "siswa" | "guru" | "kelas" | "spmb";

export type ReportFilters = {
  cari?: string;
  status?: string;
  jenisKelamin?: string;
  tingkat?: number;
};

export type ReportColumn = {
  key: string;
  label: string;
};

export type ReportDefinition = {
  module: ReportModule;
  title: string;
  columns: ReportColumn[];
};

export const reportPermissions: Record<ReportModule, string> = {
  siswa: "siswa.baca",
  guru: "guru.baca",
  kelas: "kelas.baca",
  spmb: "spmb.baca",
};

export const reportDefinitions: Record<ReportModule, ReportDefinition> = {
  siswa: {
    module: "siswa",
    title: "Laporan data siswa",
    columns: [
      { key: "nis", label: "NIS" },
      { key: "nisn", label: "NISN" },
      { key: "nama", label: "Nama siswa" },
      { key: "jenis_kelamin", label: "Jenis kelamin" },
      { key: "status", label: "Status" },
      { key: "nama_kelas", label: "Kelas aktif" },
      { key: "jumlah_wali", label: "Jumlah wali" },
      { key: "diarsipkan_pada", label: "Diarsipkan pada" },
      { key: "jenis_data", label: "Jenis data" },
    ],
  },
  guru: {
    module: "guru",
    title: "Laporan data guru/pegawai",
    columns: [
      { key: "nip", label: "NIP" },
      { key: "nama", label: "Nama" },
      { key: "jabatan", label: "Jabatan" },
      { key: "mata_pelajaran", label: "Mata pelajaran" },
      { key: "email", label: "Email" },
      { key: "telepon", label: "Telepon" },
      { key: "status", label: "Status kepegawaian" },
      { key: "diarsipkan_pada", label: "Diarsipkan pada" },
      { key: "jenis_data", label: "Jenis data" },
    ],
  },
  kelas: {
    module: "kelas",
    title: "Laporan data kelas",
    columns: [
      { key: "nama", label: "Nama kelas" },
      { key: "tingkat", label: "Tingkat" },
      { key: "wali_kelas", label: "Wali kelas" },
      { key: "jumlah_siswa", label: "Jumlah siswa" },
      { key: "kapasitas", label: "Kapasitas" },
      { key: "ruangan", label: "Ruangan" },
      { key: "diarsipkan_pada", label: "Diarsipkan pada" },
      { key: "jenis_data", label: "Jenis data" },
    ],
  },
  spmb: {
    module: "spmb",
    title: "Laporan pendaftar SPMB",
    columns: [
      { key: "nomor_pendaftaran", label: "Nomor pendaftaran" },
      { key: "nama", label: "Nama calon murid" },
      { key: "nisn", label: "NISN" },
      { key: "jenis_kelamin", label: "Jenis kelamin" },
      { key: "status", label: "Status pendaftaran" },
      { key: "gelombang", label: "Gelombang" },
      { key: "diajukan_pada", label: "Tanggal pendaftaran" },
      { key: "jenis_data", label: "Jenis data" },
    ],
  },
};
