export const getDocumentTeam = (document) =>
    document?.uploader?.team || document?.uploaderTeam || document?.team || "";

export const isOwnedByUser = (document, user) => {
    if (!document || !user?.id) return false;

    return (
        document.createdBy === user.id ||
        document.uploader?.id === user.id
    );
};

export const canViewPublishedArchive = (document, user, scope) => {
    if (document?.status !== "PUBLISHED" || !user?.id) return false;

    if (scope === "company") {
        const documentTeam = getDocumentTeam(document);
        return Boolean(documentTeam) && documentTeam !== user.team;
    }

    return isOwnedByUser(document, user);
};
