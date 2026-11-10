/**
 * Lets the signed-in user upload, replace or remove their own Salesforce profile photo from the
 * ZeroClick React app. Uses the Connect API, so the photo is the same one Salesforce shows
 * everywhere (Chatter, record owners, the User page).
 *
 *   POST   /services/apexrest/react/profile-photo   { fileName, contentType, base64Data }
 *   DELETE /services/apexrest/react/profile-photo
 *
 * Both act on UserInfo.getUserId() only: a user can never change someone else's photo.
 */
@RestResource(urlMapping='/react/profile-photo/*')
global with sharing class ProfilePhotoRestController {

    // The app crops and compresses photos before sending them, so real uploads are far smaller.
    @TestVisible
    private static final Integer MAX_BYTES = 4 * 1024 * 1024;

    @TestVisible
    private static final Set<String> ALLOWED_TYPES = new Set<String>{ 'image/jpeg', 'image/png', 'image/gif' };

    public class PhotoUpload {
        public String fileName;
        public String contentType;
        public String base64Data;
    }

    @HttpPost
    global static void upload() {
        try {
            PhotoUpload input = parse(RestContext.request.requestBody);
            Blob data = validate(input);
            ConnectApi.Photo photo = ConnectApi.UserProfiles.setPhoto(
                null,
                UserInfo.getUserId(),
                new ConnectApi.BinaryInput(data, input.contentType, input.fileName)
            );
            respond(200, describe(photo));
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    @HttpDelete
    global static void remove() {
        try {
            ConnectApi.UserProfiles.deletePhoto(null, UserInfo.getUserId());
            respond(200, new Map<String, Object>{ 'removed' => true });
        } catch (Exception error) {
            respond(400, new Map<String, String>{ 'message' => error.getMessage() });
        }
    }

    @TestVisible
    private static PhotoUpload parse(Blob body) {
        if (body == null || body.size() == 0) {
            throw new PhotoException('Choose a photo to upload.');
        }
        return (PhotoUpload) JSON.deserialize(body.toString(), PhotoUpload.class);
    }

    @TestVisible
    private static Blob validate(PhotoUpload input) {
        if (input == null || String.isBlank(input.base64Data)) {
            throw new PhotoException('Choose a photo to upload.');
        }
        String contentType = String.isBlank(input.contentType) ? '' : input.contentType.toLowerCase();
        if (!ALLOWED_TYPES.contains(contentType)) {
            throw new PhotoException('Use a JPG, PNG or GIF image.');
        }
        input.contentType = contentType;
        if (String.isBlank(input.fileName)) {
            input.fileName = 'profile-photo.' + contentType.substringAfter('/');
        }
        Blob data;
        try {
            data = EncodingUtil.base64Decode(input.base64Data);
        } catch (Exception error) {
            throw new PhotoException('The photo could not be read. Try another image.');
        }
        if (data == null || data.size() == 0) {
            throw new PhotoException('The photo is empty. Try another image.');
        }
        if (data.size() > MAX_BYTES) {
            throw new PhotoException('The photo is too large. Use an image under 4 MB.');
        }
        return data;
    }

    @TestVisible
    private static Map<String, Object> describe(ConnectApi.Photo photo) {
        return new Map<String, Object>{
            'photoVersionId' => photo?.photoVersionId,
            'smallPhotoUrl' => photo?.smallPhotoUrl,
            'mediumPhotoUrl' => photo?.mediumPhotoUrl,
            'largePhotoUrl' => photo?.largePhotoUrl,
            'fullEmailPhotoUrl' => photo?.fullEmailPhotoUrl
        };
    }

    private static void respond(Integer statusCode, Object body) {
        RestResponse response = RestContext.response;
        if (response == null) return;
        response.statusCode = statusCode;
        response.addHeader('Content-Type', 'application/json');
        response.responseBody = Blob.valueOf(JSON.serialize(body));
    }

    public class PhotoException extends Exception {}
}
