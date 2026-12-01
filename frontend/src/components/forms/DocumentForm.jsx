import { useState } from "react";
import Button from "../ui/Button";
import FileUpload from "./FileUpload";
import FormField from "./FormField";
import SelectField from "./SelectField";

const DEFAULT_WORK_UNIT_OPTIONS = ["WCTR", "Data Center"];

const emptyFormData = {
    jobName: "",
    documentType: "",
    documentNumber: "",
    workExecution: "",
    workUnit: "",
    contractDate: "",
    workDate: "",
    valueBeforePpn: "",
    valueAfterPpn: "",
    file: null,
    files: [],
};

const requiredFields = [
    ["jobName", "Nama Pekerjaan"],
    ["documentType", "Jenis Dokumen"],
    ["documentNumber", "Nomor Dokumen"],
    ["workExecution", "Pelaksanaan Pekerjaan"],
    ["workUnit", "Unit Pekerjaan"],
    ["contractDate", "Tanggal Kontrak"],
    ["workDate", "Tanggal Pekerjaan"],
    ["file", "Dokumen"],
];

const createInitialFormData = (initialData) => ({
    ...emptyFormData,
    jobName: initialData?.jobName ?? initialData?.title ?? "",
    documentType: initialData?.documentTypeId ? String(initialData.documentTypeId) : "",
    documentNumber: initialData?.documentNumber ?? "",
    workExecution: initialData?.workExecution ?? "",
    workUnit: initialData?.workUnit ?? "",
    contractDate:
        initialData?.contractDate ?? initialData?.ContractDate ?? "",
    workDate: initialData?.workDate ?? "",
    valueBeforePpn: initialData?.valueBeforePpn ?? "",
    valueAfterPpn: initialData?.valueAfterPpn ?? "",
    file: null,
    files: [],
});

const DocumentForm = ({
    team,
    documentTypeOptions,
    workUnitOptions = DEFAULT_WORK_UNIT_OPTIONS,
    initialData = null,
    heading,
    onSubmit,
    onCancel,
    isSubmitting = false,
    allowIncompleteSubmit = false,
    disableFileUpload = false,
}) => {
    const [formData, setFormData] = useState(() =>
        createInitialFormData(initialData),
    );
    const [errors, setErrors] = useState({});

    const availableDocumentTypes = (documentTypeOptions || []).map((item) =>
        typeof item === "string" ? item : ({ value: String(item.document_type_id ?? item.value), label: item.document_type_name ?? item.label })
    );

    const handleChange = (event) => {
        const { name, value } = event.target;

        setFormData((currentData) => ({
            ...currentData,
            [name]: value,
        }));

        setErrors((currentErrors) => ({
            ...currentErrors,
            [name]: "",
        }));
    };

    const handleCurrencyChange = (name, value) => {
        setFormData((currentData) => ({
            ...currentData,
            [name]: value,
        }));

        setErrors((currentErrors) => ({
            ...currentErrors,
            [name]: "",
        }));
    };

    const handleFileChange = (files) => {
        const selectedFiles = [...(formData.files || []), ...files];
        if (selectedFiles.length > 5) {
            setErrors((currentErrors) => ({ ...currentErrors, file: "Maksimal 5 lampiran." }));
            return;
        }
        const oversizedFile = selectedFiles.find((item) => item.size > 10 * 1024 * 1024);
        if (oversizedFile) {
            setErrors((currentErrors) => ({ ...currentErrors, file: `${oversizedFile.name} melebihi batas 10 MB.` }));
            return;
        }
        setFormData((currentData) => ({
            ...currentData,
            files: selectedFiles,
            file: selectedFiles[0] ?? null,
        }));

        setErrors((currentErrors) => ({
            ...currentErrors,
            file: "",
        }));
    };

    const handleSubmit = (event) => {
        event.preventDefault();

        // Create flow perlu menerima data tidak lengkap agar pengguna bisa
        // memilih menyimpannya sebagai draft.
        if (allowIncompleteSubmit) {
            setErrors({});
            onSubmit?.({ ...formData, team });
            return;
        }

        const nextErrors = {};

        requiredFields.forEach(([fieldName, label]) => {
            const value = fieldName === "file"
                ? (formData.files?.length || initialData?.attachments?.length)
                : formData[fieldName];
            const isEmpty =
                value === null ||
                value === undefined ||
                (typeof value === "string" && value.trim() === "");

            if (isEmpty) nextErrors[fieldName] = `${label} wajib diisi.`;
        });

        setErrors(nextErrors);

        if (Object.keys(nextErrors).length > 0 || isSubmitting) return;

        // Parent menerima data yang sudah valid dan menentukan alur simpan berikutnya.
        onSubmit?.({ ...formData, team });
    };

    const isEditing = Boolean(initialData);

    return (
        <section className="mx-auto w-full max-w-5xl rounded-2xl bg-white p-6 shadow-xl sm:p-10">
            <h1 className="mb-10 text-center text-2xl font-semibold text-emerald sm:mb-12 sm:text-3xl">
                {heading || (isEditing ? "Edit Arsip Dokumen" : "Buat Arsip Dokumen")}
            </h1>

            <form onSubmit={handleSubmit} noValidate className="space-y-7">
                <FormField
                    label="Nama Pekerjaan"
                    name="jobName"
                    value={formData.jobName}
                    onChange={handleChange}
                    placeholder="Ketik di sini..."
                    error={errors.jobName}
                    required
                    disabled={isSubmitting}
                />

                <SelectField
                    label="Jenis Dokumen"
                    name="documentType"
                    value={formData.documentType}
                    onChange={handleChange}
                    options={availableDocumentTypes}
                    placeholder="Pilih Jenis Dokumen"
                    error={errors.documentType}
                    disabled={isSubmitting}
                />

                <FormField
                    label="Nomor Dokumen"
                    name="documentNumber"
                    value={formData.documentNumber}
                    onChange={handleChange}
                    placeholder="Ketik di sini..."
                    error={errors.documentNumber}
                    required
                    disabled={isSubmitting}
                />

                <FormField
                    label="Pelaksanaan Pekerjaan"
                    name="workExecution"
                    value={formData.workExecution}
                    onChange={handleChange}
                    placeholder="Ketik di sini..."
                    error={errors.workExecution}
                    required
                    disabled={isSubmitting}
                />

                <SelectField
                    label="Unit Pekerjaan"
                    name="workUnit"
                    value={formData.workUnit}
                    onChange={handleChange}
                    options={workUnitOptions}
                    placeholder="Pilih Unit Pekerjaan"
                    error={errors.workUnit}
                    disabled={isSubmitting}
                />

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <FormField
                        label="Tanggal Kontrak"
                        type="date"
                        name="contractDate"
                        value={formData.contractDate}
                        onChange={handleChange}
                        error={errors.contractDate}
                        required
                        disabled={isSubmitting || disableFileUpload}
                    />

                    <FormField
                        label="Tanggal Pekerjaan"
                        type="date"
                        name="workDate"
                        value={formData.workDate}
                        onChange={handleChange}
                        error={errors.workDate}
                        required
                        disabled={isSubmitting}
                    />
                </div>

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <FormField
                        label="Nilai Pekerjaan Sebelum PPN"
                        type="currency"
                        name="valueBeforePpn"
                        value={formData.valueBeforePpn}
                        onValueChange={(value) =>
                            handleCurrencyChange("valueBeforePpn", value)
                        }
                        placeholder="Masukkan nilai"
                        error={errors.valueBeforePpn}
                        disabled={isSubmitting}
                    />

                    <FormField
                        label="Nilai Pekerjaan Setelah PPN"
                        type="currency"
                        name="valueAfterPpn"
                        value={formData.valueAfterPpn}
                        onValueChange={(value) =>
                            handleCurrencyChange("valueAfterPpn", value)
                        }
                        placeholder="Masukkan nilai"
                        error={errors.valueAfterPpn}
                        disabled={isSubmitting}
                    />
                </div>

                <div>
                    <p className="mb-2 block text-left text-base font-semibold text-emerald">
                        Upload Dokumen
                    </p>
                    <FileUpload
                        name="attachments"
                        file={formData.file}
                        files={formData.files}
                        existingFiles={initialData?.attachments || []}
                        onFileChange={handleFileChange}
                        error={errors.file}
                        disabled={isSubmitting}
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                    />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                    <Button
                        type="button"
                        variant="danger"
                        className="min-h-8 rounded-full px-6 py-1"
                        onClick={onCancel}
                        disabled={isSubmitting}
                    >
                        Batal
                    </Button>

                    <Button
                        type="submit"
                        variant="primary"
                        className="min-h-8 rounded-full px-6 py-1"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "Menyimpan..." : "Simpan"}
                    </Button>
                </div>
            </form>
        </section>
    );
};

export default DocumentForm;
