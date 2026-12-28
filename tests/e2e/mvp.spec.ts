import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const adminEmail = "admin@sias.test";
const adminPassword = "Stage8-Admin-Password-2026!";
const originHeaders = { Origin: baseURL };

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Kata sandi").fill(adminPassword);
  await page.getByRole("button", { name: "Masuk ke SIAS" }).click();
  await expect(
    page.getByRole("heading", { name: /Selamat datang/ }),
  ).toBeVisible();
}

async function dataFrom<T>(response: Awaited<ReturnType<APIRequestContext["get"]>>) {
  const payload: unknown = await response.json();
  expect(payload).toHaveProperty("data");
  return (payload as { data: T }).data;
}

async function getJson<T>(api: APIRequestContext, route: string) {
  const response = await api.get(route);
  expect(response.status(), `GET ${route}`).toBe(200);
  return dataFrom<T>(response);
}

async function postJson<T>(
  api: APIRequestContext,
  route: string,
  body: Record<string, unknown>,
  status = 201,
) {
  const response = await api.post(route, {
    data: body,
    headers: originHeaders,
  });
  if (response.status() !== status) {
    throw new Error(`POST ${route}: ${await response.text()}`);
  }
  return dataFrom<T>(response);
}

async function patchJson<T>(
  api: APIRequestContext,
  route: string,
  body: Record<string, unknown>,
  status = 200,
) {
  const response = await api.patch(route, {
    data: body,
    headers: originHeaders,
  });
  if (response.status() !== status) {
    throw new Error(`PATCH ${route}: ${await response.text()}`);
  }
  return dataFrom<T>(response);
}

async function signInApi(
  api: APIRequestContext,
  email: string,
  password: string,
) {
  const response = await api.post("/api/login", {
    data: { email, password },
    headers: originHeaders,
  });
  expect(response.status(), `Login ${email}`).toBe(200);
}

test("login, logout, UI states, and responsive layouts", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(adminEmail);
  await page.getByLabel("Kata sandi").fill("wrong-password");
  await page.getByRole("button", { name: "Masuk ke SIAS" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "Email atau kata sandi salah.",
  );

  await page.getByLabel("Kata sandi").fill(adminPassword);
  await page.route(
    "**/api/login",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Masuk ke SIAS" }).click();
  await expect(page.getByRole("button", { name: /Memeriksa/ })).toBeDisabled();
  await expect(
    page.getByRole("heading", { name: /Selamat datang/ }),
  ).toBeVisible();

  for (const width of [360, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const dimensions = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(
      dimensions.viewport,
    );
  }

  await page.goto("/master/siswa");
  const search = page.getByRole("textbox", { name: "Cari data siswa" });
  await search.fill(`no-results-${randomUUID()}`);
  await expect(page.getByText("Data tidak ditemukan.")).toBeVisible();

  const logout = await page.context().request.post(`${baseURL}/api/logout`, {
    headers: originHeaders,
  });
  expect(logout.status()).toBe(200);
  const protectedResponse = await page.context().request.get(
    `${baseURL}/api/siswa`,
  );
  expect(protectedResponse.status()).toBe(401);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
});

test("server-side permissions match all configured roles", async ({
  page,
  playwright,
}) => {
  await signIn(page);
  const admin = page.context().request;
  const roleData = await getJson<{ items: Array<{ id: number; kode: string }> }>(
    admin,
    "/api/peran",
  );
  const roleIds = new Map(roleData.items.map((role) => [role.kode, role.id]));
  const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
  const teacher = await postJson<{ id: number }>(admin, "/api/guru", {
    nama: `Guru izin ${suffix}`,
    nip: `NIP-${suffix}`,
    jabatan: "Guru",
    status: "aktif",
  });

  const roleCases = [
    ["operator", { siswa: 200, backup: 403 }],
    ["guru", { jadwal: 200, siswa: 403 }],
    ["kepala_sekolah", { laporan: 200, backup: 403 }],
    ["bendahara", { spp: 200, siswa: 403 }],
    ["orang_tua", { siswa: 403, spp: 403 }],
  ] as const;
  const credentials = new Map<string, { email: string; password: string }>();

  for (const [roleCode] of roleCases) {
    const roleId = roleIds.get(roleCode);
    if (roleId === undefined) {
      throw new Error(`Missing role ${roleCode}.`);
    }
    const email = `${roleCode}-${suffix}@sias.test`;
    const password = `Stage8-${roleCode}-Password-2026!`;
    await postJson(admin, "/api/pengguna", {
      nama: `Penguji ${roleCode}`,
      email,
      peran_id: roleId!,
      password,
      guru_id: roleCode === "guru" ? teacher.id : null,
      aktif: true,
    });
    credentials.set(roleCode, { email, password });
  }

  const checks: Record<string, Array<[string, number]>> = {
    operator: [
      ["/api/siswa", 200],
      ["/api/backup", 403],
    ],
    guru: [
      ["/api/akademik/jadwal", 200],
      ["/api/siswa", 403],
    ],
    kepala_sekolah: [
      ["/api/laporan/siswa", 200],
      ["/api/backup", 403],
    ],
    bendahara: [
      ["/api/spp", 200],
      ["/api/siswa", 403],
    ],
    orang_tua: [
      ["/api/siswa", 403],
      ["/api/spp", 403],
    ],
  };

  for (const [roleCode, endpoints] of Object.entries(checks)) {
    const account = credentials.get(roleCode);
    if (!account) {
      throw new Error(`Missing test credentials for ${roleCode}.`);
    }
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: originHeaders,
    });
    try {
      await signInApi(api, account.email, account.password);
      for (const [route, expectedStatus] of endpoints) {
        const response = await api.get(route);
        expect(
          response.status(),
          `${roleCode} access to ${route}`,
        ).toBe(expectedStatus);
      }
    } finally {
      await api.dispose();
    }
  }

  const adminBackup = await admin.get("/api/backup");
  expect(adminBackup.status()).toBe(200);
});

test("CRUD, relationships, validation, reports, and concurrent data", async ({
  page,
}) => {
  await signIn(page);
  const api = page.context().request;
  const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
  const yearData = await getJson<{ items: Array<{ id: number; aktif: number }> }>(
    api,
    "/api/tahun-ajaran",
  );
  const activeYear = yearData.items.find((year) => year.aktif === 1);
  expect(activeYear).toBeDefined();

  const teacher = await postJson<{ id: number }>(api, "/api/guru", {
    nama: `Guru CRUD ${suffix}`,
    nip: `NIP-${suffix}`,
    jabatan: "Guru",
    status: "aktif",
  });
  await patchJson(api, "/api/guru", {
    id: teacher.id,
    nama: `Guru CRUD ${suffix} diperbarui`,
    nip: `NIP-${suffix}`,
    jabatan: "Wali kelas",
    email: "",
    telepon: "",
    alamat: "",
    status: "aktif",
    mata_pelajaran_ids: [],
  });

  const guardian = await postJson<{ id: number }>(api, "/api/orang-tua", {
    nama: `Wali CRUD ${suffix}`,
    nik: `NIK-${suffix}`,
    telepon: "081234567890",
    email: "",
    alamat: "Alamat uji",
  });
  await patchJson(api, "/api/orang-tua", {
    id: guardian.id,
    nama: `Wali CRUD ${suffix} diperbarui`,
    nik: `NIK-${suffix}`,
    telepon: "081234567890",
    email: "",
    alamat: "Alamat uji",
  });

  const studentNis = `S-${suffix}`;
  const studentName = `Siswa CRUD ${suffix}`;
  const student = await postJson<{ id: number }>(api, "/api/siswa", {
    nama: studentName,
    nis: studentNis,
    nisn: "",
    jenis_kelamin: "L",
    tempat_lahir: "Bandung",
    tanggal_lahir: "2012-04-12",
    alamat: "Alamat uji",
    status: "aktif",
  });
  await patchJson(api, "/api/siswa", {
    id: student.id,
    nama: `${studentName} diperbarui`,
    nis: studentNis,
    nisn: "",
    jenis_kelamin: "L",
    tempat_lahir: "Bandung",
    tanggal_lahir: "2012-04-12",
    alamat: "Alamat uji",
    status: "aktif",
  });
  await postJson(api, `/api/siswa/${student.id}/wali`, {
    orang_tua_id: guardian.id,
    hubungan: "Ibu",
    utama: true,
  });
  const guardians = await getJson<{ items: Array<{ id: number; utama: number }> }>(
    api,
    `/api/siswa/${student.id}/wali`,
  );
  expect(guardians.items).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: guardian.id })]),
  );

  const schoolClass = await postJson<{ id: number }>(api, "/api/kelas", {
    nama: `Kelas CRUD ${suffix}`,
    tingkat: 6,
    wali_kelas_id: teacher.id,
    kapasitas: 40,
    ruangan: "Ruang Uji",
  });
  await patchJson(api, "/api/kelas", {
    id: schoolClass.id,
    nama: `Kelas CRUD ${suffix} diperbarui`,
    tingkat: 6,
    wali_kelas_id: teacher.id,
    kapasitas: 45,
    ruangan: "Ruang Uji",
  });
  await postJson(api, `/api/siswa/${student.id}/kelas`, {
    kelas_id: schoolClass.id,
    tahun_ajaran_id: activeYear!.id,
    mulai_pada: new Date().toISOString().slice(0, 10),
  });

  const invalidStudent = await api.post("/api/siswa", {
    data: { nama: "", nis: "", jenis_kelamin: "L", status: "aktif" },
    headers: originHeaders,
  });
  expect(invalidStudent.status()).toBe(400);

  const bulkStudents = await Promise.all(
    Array.from({ length: 25 }, (_, index) =>
      postJson<{ id: number }>(api, "/api/siswa", {
        nama: `Siswa Banyak ${suffix} ${index + 1}`,
        nis: `B-${suffix}-${index + 1}`,
        jenis_kelamin: index % 2 === 0 ? "L" : "P",
        status: "aktif",
      }),
    ),
  );
  expect(bulkStudents).toHaveLength(25);

  const concurrentGuardians = await Promise.all(
    Array.from({ length: 8 }, (_, index) =>
      postJson<{ id: number }>(api, "/api/orang-tua", {
        nama: `Wali Bersamaan ${suffix} ${index + 1}`,
        nik: `C-${suffix}-${index + 1}`,
      }),
    ),
  );
  expect(new Set(concurrentGuardians.map((guardianRow) => guardianRow.id)).size).toBe(8);

  const students = await getJson<{ items: Array<{ nama: string }> }>(
    api,
    "/api/siswa",
  );
  expect(
    students.items.filter((item) => item.nama.startsWith(`Siswa Banyak ${suffix}`)),
  ).toHaveLength(25);
  const report = await getJson<{ items: Array<{ nama: string }> }>(
    api,
    `/api/laporan/siswa?cari=${encodeURIComponent(studentName)}`,
  );
  expect(report.items.some((item) => item.nama === `${studentName} diperbarui`)).toBe(
    true,
  );

  const excel = await api.get("/api/laporan/siswa/excel");
  expect(excel.status()).toBe(200);
  expect(excel.headers()["content-type"]).toContain(
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  expect((await excel.body()).byteLength).toBeGreaterThan(100);

  await api.delete(`/api/siswa/${student.id}/wali`, {
    data: { orang_tua_id: guardian.id },
    headers: originHeaders,
  });
});

test("SPMB registration, document review, selection, and student conversion", async ({
  page,
  playwright,
}) => {
  await signIn(page);
  const admin = page.context().request;
  const years = await getJson<{ items: Array<{ id: number; aktif: number }> }>(
    admin,
    "/api/tahun-ajaran",
  );
  const year = years.items.find((item) => item.aktif === 1);
  expect(year).toBeDefined();

  const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
  const starts = new Date().toISOString().slice(0, 10);
  const ends = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const cycle = await postJson<{ id: number }>(admin, "/api/spmb/admin", {
    nama: `Gelombang Uji ${suffix}`,
    tahun_ajaran_id: year!.id,
    mulai_pendaftaran: starts,
    akhir_pendaftaran: ends,
    kuota: 10,
    informasi: "Pendaftaran uji",
    status: "konsep",
  });
  await patchJson(admin, "/api/spmb/admin", {
    id: cycle.id,
    status: "buka",
  });

  const registration = await admin.post("/api/spmb/daftar", {
    headers: originHeaders,
    multipart: {
      nama: `Calon Murid ${suffix}`,
      nisn: `7${Date.now().toString().slice(-9)}`,
      jenis_kelamin: "L",
      tempat_lahir: "Bandung",
      tanggal_lahir: "2014-05-10",
      alamat: "Alamat calon murid",
      wali_nama: `Wali Calon ${suffix}`,
      wali_hubungan: "Ibu",
      wali_telepon: "081234567890",
      dokumen: {
        name: "dokumen-uji.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\nSIAS stage 8 test\n%%EOF\n"),
      },
    },
  });
  expect(registration.status()).toBe(201);
  const registered = await dataFrom<{
    id: number;
    nomorPendaftaran: string;
    kodeHasil: string;
  }>(registration);

  const publicResult = await admin.post("/api/spmb/hasil", {
    data: {
      nomor_pendaftaran: registered.nomorPendaftaran,
      kode_hasil: registered.kodeHasil,
    },
  });
  expect(publicResult.status()).toBe(200);
  expect(await publicResult.json()).toMatchObject({
    data: { status: "diajukan" },
  });

  const spmbData = await getJson<{
    pendaftar: Array<{
      id: number;
      status: string;
      documents: Array<{ id: number; status: string }>;
    }>;
  }>(admin, "/api/spmb/admin");
  const applicant = spmbData.pendaftar.find(
    (item) => item.id === registered.id,
  );
  expect(applicant?.status).toBe("diajukan");
  const documentId = applicant?.documents[0]?.id;
  expect(documentId).toBeDefined();

  const anonymous = await playwright.request.newContext({ baseURL });
  try {
    const privateDocument = await anonymous.get(
      `/api/spmb/admin/dokumen/${documentId}`,
    );
    expect(privateDocument.status()).toBe(401);
  } finally {
    await anonymous.dispose();
  }
  const privateDocument = await admin.get(
    `/api/spmb/admin/dokumen/${documentId}`,
  );
  expect(privateDocument.status()).toBe(200);
  expect(privateDocument.headers()["content-type"]).toBe("application/pdf");

  const prematureVerification = await admin.patch(
    `/api/spmb/admin/${registered.id}/status`,
    { data: { status: "terverifikasi" }, headers: originHeaders },
  );
  expect(prematureVerification.status()).toBe(409);
  await patchJson(admin, `/api/spmb/admin/dokumen/${documentId}`, {
    status: "diterima",
  });
  await patchJson(admin, `/api/spmb/admin/${registered.id}/status`, {
    status: "terverifikasi",
  });
  await postJson(
    admin,
    `/api/spmb/admin/${registered.id}/seleksi`,
    { tahap: "Tes administrasi", hasil: "lulus" },
  );
  await patchJson(admin, `/api/spmb/admin/${registered.id}/status`, {
    status: "diterima",
  });
  await patchJson(admin, `/api/spmb/admin/${registered.id}/status`, {
    status: "registrasi_ulang",
  });

  const student = await postJson<{ siswaId: number }>(
    admin,
    `/api/spmb/admin/${registered.id}/konversi`,
    { nis: `SP-${suffix}` },
  );
  expect(student.siswaId).toBeGreaterThan(0);
  const converted = await getJson<{ items: Array<{ id: number; nama: string }> }>(
    admin,
    "/api/siswa",
  );
  expect(
    converted.items.some(
      (item) => item.id === student.siswaId && item.nama === `Calon Murid ${suffix}`,
    ),
  ).toBe(true);
  const report = await getJson<{ items: Array<{ nomor_pendaftaran: string }> }>(
    admin,
    `/api/laporan/spmb?cari=${encodeURIComponent(registered.nomorPendaftaran)}`,
  );
  expect(report.items).toHaveLength(1);

  await patchJson(admin, "/api/spmb/admin", {
    id: cycle.id,
    status: "tutup",
  });
});

test("backup and restore return the database to its saved state", async ({
  page,
}) => {
  await signIn(page);
  const api = page.context().request;
  const suffix = randomUUID().replaceAll("-", "").slice(0, 20);
  const beforeBackup = await postJson<{ id: number }>(
    api,
    "/api/orang-tua",
    { nama: `Wali sebelum backup ${suffix}`, nik: `BACKUP-${suffix}` },
  );
  expect(beforeBackup.id).toBeGreaterThan(0);

  const backup = await postJson<{ id: number }>(api, "/api/backup", {});
  const afterBackup = await postJson<{ id: number }>(
    api,
    "/api/orang-tua",
    { nama: `Wali sesudah backup ${suffix}`, nik: `RESTORE-${suffix}` },
  );
  expect(afterBackup.id).toBeGreaterThan(0);

  await patchJson(api, "/api/backup", {
    id: backup.id,
    konfirmasi: true,
  });

  const newSession = await page.context().request.post(`${baseURL}/api/login`, {
    data: { email: adminEmail, password: adminPassword },
    headers: originHeaders,
  });
  expect(newSession.status()).toBe(200);
  const guardians = await getJson<{ items: Array<{ nama: string }> }>(
    api,
    "/api/orang-tua",
  );
  expect(guardians.items.some((item) => item.nama === `Wali sebelum backup ${suffix}`)).toBe(
    true,
  );
  expect(guardians.items.some((item) => item.nama === `Wali sesudah backup ${suffix}`)).toBe(
    false,
  );
});
