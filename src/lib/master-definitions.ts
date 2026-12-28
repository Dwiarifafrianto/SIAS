export type MasterModule =
  | "pengguna"
  | "peran"
  | "siswa"
  | "orang-tua"
  | "guru"
  | "kelas"
  | "tahun-ajaran"
  | "mata-pelajaran";

export type MasterOption = {
  value: string;
  label: string;
};

export type MasterField = {
  name: string;
  label: string;
  type:
    | "text"
    | "email"
    | "tel"
    | "password"
    | "number"
    | "date"
    | "select"
    | "multiselect"
    | "checkbox";
  required?: boolean;
  requiredOnCreate?: boolean;
  min?: number;
  max?: number;
  options?: MasterOption[];
  help?: string;
};

export type MasterColumn = {
  key: string;
  label: string;
  format?: "status" | "boolean" | "gender";
};

export type MasterDefinition = {
  modul: MasterModule;
  judul: string;
  deskripsi: string;
  izinBaca: string;
  izinUbah: string;
  fields: MasterField[];
  columns: MasterColumn[];
  arsipkan?: boolean;
  hanyaBaca?: boolean;
};

export type MasterOptions = {
  roles?: MasterOption[];
  teachers?: MasterOption[];
  subjects?: MasterOption[];
};

export type MasterRow = Record<
  string,
  string | number | boolean | null | undefined
> & { id: number };

export function getMasterDefinition(
  modul: MasterModule,
  options: MasterOptions = {},
): MasterDefinition {
  switch (modul) {
    case "pengguna":
      return {
        modul,
        judul: "Pengguna",
        deskripsi: "Kelola akun, peran, dan status akses pengguna.",
        izinBaca: "pengguna.baca",
        izinUbah: "pengguna.ubah",
        fields: [
          { name: "nama", label: "Nama lengkap", type: "text", required: true },
          { name: "email", label: "Email", type: "email", required: true },
          {
            name: "peran_id",
            label: "Peran",
            type: "select",
            required: true,
            options: options.roles,
          },
          {
            name: "guru_id",
            label: "Profil guru",
            type: "select",
            options: options.teachers,
            help: "Wajib dipilih untuk akun dengan peran Guru.",
          },
          {
            name: "password",
            label: "Kata sandi awal",
            type: "password",
            requiredOnCreate: true,
            help: "Minimal 12 dan maksimal 72 byte UTF-8.",
          },
          { name: "aktif", label: "Akun aktif", type: "checkbox" },
        ],
        columns: [
          { key: "nama", label: "Nama" },
          { key: "email", label: "Email" },
          { key: "nama_peran", label: "Peran" },
          { key: "nama_guru", label: "Profil guru" },
          { key: "aktif", label: "Status", format: "boolean" },
        ],
      };
    case "peran":
      return {
        modul,
        judul: "Peran dan hak akses",
        deskripsi: "Daftar peran serta izin yang berlaku pada tiap peran.",
        izinBaca: "peran.baca",
        izinUbah: "peran.baca",
        fields: [],
        columns: [
          { key: "nama", label: "Peran" },
          { key: "kode", label: "Kode" },
          { key: "deskripsi", label: "Keterangan" },
          { key: "jumlah_pengguna", label: "Pengguna" },
          { key: "daftar_izin", label: "Hak akses" },
        ],
        hanyaBaca: true,
      };
    case "siswa":
      return {
        modul,
        judul: "Data siswa",
        deskripsi: "Kelola identitas siswa dan status kesiswaan.",
        izinBaca: "siswa.baca",
        izinUbah: "siswa.ubah",
        arsipkan: true,
        fields: [
          { name: "nama", label: "Nama lengkap", type: "text", required: true },
          { name: "nis", label: "NIS", type: "text", required: true },
          {
            name: "nisn",
            label: "NISN",
            type: "text",
            help: "Boleh dikosongkan jika siswa belum memilikinya.",
          },
          {
            name: "jenis_kelamin",
            label: "Jenis kelamin",
            type: "select",
            required: true,
            options: [
              { value: "L", label: "Laki-laki" },
              { value: "P", label: "Perempuan" },
            ],
          },
          { name: "tempat_lahir", label: "Tempat lahir", type: "text" },
          { name: "tanggal_lahir", label: "Tanggal lahir", type: "date" },
          { name: "alamat", label: "Alamat", type: "text" },
          {
            name: "status",
            label: "Status siswa",
            type: "select",
            required: true,
            options: [
              { value: "aktif", label: "Aktif" },
              { value: "lulus", label: "Lulus" },
              { value: "pindah", label: "Pindah" },
              { value: "keluar", label: "Keluar" },
            ],
          },
        ],
        columns: [
          { key: "nis", label: "NIS" },
          { key: "nisn", label: "NISN" },
          { key: "nama", label: "Nama" },
          { key: "jenis_kelamin", label: "Jenis kelamin", format: "gender" },
          { key: "status", label: "Status", format: "status" },
          { key: "nama_kelas_aktif", label: "Kelas saat ini" },
          { key: "jumlah_wali", label: "Wali" },
        ],
      };
    case "orang-tua":
      return {
        modul,
        judul: "Orang tua/wali",
        deskripsi: "Kelola kontak wali dan hubungannya dengan siswa.",
        izinBaca: "orang_tua.baca",
        izinUbah: "orang_tua.ubah",
        arsipkan: true,
        fields: [
          { name: "nama", label: "Nama lengkap", type: "text", required: true },
          { name: "nik", label: "NIK", type: "text" },
          { name: "email", label: "Email", type: "email" },
          { name: "telepon", label: "Nomor telepon", type: "tel" },
          { name: "alamat", label: "Alamat", type: "text" },
        ],
        columns: [
          { key: "nama", label: "Nama" },
          { key: "nik", label: "NIK" },
          { key: "telepon", label: "Telepon" },
          { key: "email", label: "Email" },
          { key: "jumlah_siswa", label: "Siswa terhubung" },
        ],
      };
    case "guru":
      return {
        modul,
        judul: "Guru dan pegawai",
        deskripsi: "Kelola identitas, jabatan, kontak, dan status kepegawaian.",
        izinBaca: "guru.baca",
        izinUbah: "guru.ubah",
        arsipkan: true,
        fields: [
          { name: "nama", label: "Nama lengkap", type: "text", required: true },
          { name: "nip", label: "NIP", type: "text" },
          { name: "jabatan", label: "Jabatan", type: "text" },
          {
            name: "mata_pelajaran_ids",
            label: "Mata pelajaran yang diampu",
            type: "multiselect",
            options: options.subjects,
          },
          { name: "email", label: "Email", type: "email" },
          { name: "telepon", label: "Nomor telepon", type: "tel" },
          { name: "alamat", label: "Alamat", type: "text" },
          {
            name: "status",
            label: "Status kepegawaian",
            type: "select",
            required: true,
            options: [
              { value: "aktif", label: "Aktif" },
              { value: "nonaktif", label: "Nonaktif" },
            ],
          },
        ],
        columns: [
          { key: "nip", label: "NIP" },
          { key: "nama", label: "Nama" },
          { key: "nama_jabatan", label: "Jabatan" },
          { key: "mata_pelajaran", label: "Mata pelajaran" },
          { key: "telepon", label: "Telepon" },
          { key: "status", label: "Status", format: "status" },
        ],
      };
    case "kelas":
      return {
        modul,
        judul: "Data kelas",
        deskripsi: "Kelola wali kelas, kapasitas, ruangan, dan anggota kelas.",
        izinBaca: "kelas.baca",
        izinUbah: "kelas.ubah",
        arsipkan: true,
        fields: [
          { name: "nama", label: "Nama kelas", type: "text", required: true },
          {
            name: "tingkat",
            label: "Tingkat",
            type: "number",
            required: true,
            min: 1,
            max: 12,
          },
          {
            name: "wali_kelas_id",
            label: "Wali kelas",
            type: "select",
            options: options.teachers,
          },
          {
            name: "kapasitas",
            label: "Kapasitas",
            type: "number",
            required: true,
            min: 1,
          },
          { name: "ruangan", label: "Ruangan", type: "text" },
        ],
        columns: [
          { key: "nama", label: "Kelas" },
          { key: "tingkat", label: "Tingkat" },
          { key: "nama_wali_kelas", label: "Wali kelas" },
          { key: "jumlah_siswa", label: "Anggota" },
          { key: "kapasitas", label: "Kapasitas" },
          { key: "ruangan", label: "Ruangan" },
        ],
      };
    case "tahun-ajaran":
      return {
        modul,
        judul: "Tahun ajaran",
        deskripsi: "Kelola periode tahun ajaran dan periode yang sedang aktif.",
        izinBaca: "tahun_ajaran.baca",
        izinUbah: "tahun_ajaran.ubah",
        fields: [
          { name: "nama", label: "Nama periode", type: "text", required: true },
          {
            name: "mulai_pada",
            label: "Tanggal mulai",
            type: "date",
            required: true,
          },
          {
            name: "selesai_pada",
            label: "Tanggal selesai",
            type: "date",
            required: true,
          },
          { name: "aktif", label: "Tahun ajaran aktif", type: "checkbox" },
        ],
        columns: [
          { key: "nama", label: "Tahun ajaran" },
          { key: "mulai_pada", label: "Mulai" },
          { key: "selesai_pada", label: "Selesai" },
          { key: "aktif", label: "Status", format: "boolean" },
        ],
      };
    case "mata-pelajaran":
      return {
        modul,
        judul: "Mata pelajaran",
        deskripsi: "Kelola kode, nama, dan status mata pelajaran.",
        izinBaca: "mata_pelajaran.baca",
        izinUbah: "mata_pelajaran.ubah",
        fields: [
          { name: "kode", label: "Kode", type: "text", required: true },
          { name: "nama", label: "Nama", type: "text", required: true },
          { name: "deskripsi", label: "Deskripsi", type: "text" },
          { name: "aktif", label: "Mata pelajaran aktif", type: "checkbox" },
        ],
        columns: [
          { key: "kode", label: "Kode" },
          { key: "nama", label: "Nama" },
          { key: "deskripsi", label: "Deskripsi" },
          { key: "aktif", label: "Status", format: "boolean" },
        ],
      };
  }
}

export function isMasterModule(value: string): value is MasterModule {
  return [
    "pengguna",
    "peran",
    "siswa",
    "orang-tua",
    "guru",
    "kelas",
    "tahun-ajaran",
    "mata-pelajaran",
  ].includes(value);
}
