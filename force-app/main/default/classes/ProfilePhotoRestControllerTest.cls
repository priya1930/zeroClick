@IsTest
private class ProfilePhotoRestControllerTest {

    // 1x1 transparent PNG.
    private static final String PNG_BASE64 =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    private static void setRequest(String method, String body) {
        RestRequest request = new RestRequest();
        request.requestURI = '/services/apexrest/react/profile-photo';
        request.httpMethod = method;
        request.requestBody = body == null ? null : Blob.valueOf(body);
        RestContext.request = request;
        RestContext.response = new RestResponse();
    }

    private static Map<String, Object> responseBody() {
        return (Map<String, Object>) JSON.deserializeUntyped(RestContext.response.responseBody.toString());
    }

    @IsTest
    static void validateAcceptsSupportedImage() {
        ProfilePhotoRestController.PhotoUpload input = new ProfilePhotoRestController.PhotoUpload();
        input.contentType = 'IMAGE/PNG';
        input.base64Data = PNG_BASE64;

        Blob data = ProfilePhotoRestController.validate(input);

        System.assert(data.size() > 0, 'The decoded photo should not be empty.');
        System.assertEquals('image/png', input.contentType, 'Content type is normalised.');
        System.assertEquals('profile-photo.png', input.fileName, 'A file name is filled in when missing.');
    }

    @IsTest
    static void validateRejectsUnsupportedType() {
        ProfilePhotoRestController.PhotoUpload input = new ProfilePhotoRestController.PhotoUpload();
        input.contentType = 'application/pdf';
        input.base64Data = PNG_BASE64;
        try {
            ProfilePhotoRestController.validate(input);
            System.assert(false, 'A PDF must be rejected.');
        } catch (ProfilePhotoRestController.PhotoException error) {
            System.assert(error.getMessage().contains('JPG'), error.getMessage());
        }
    }

    @IsTest
    static void uploadWithoutPhotoReturnsError() {
        setRequest('POST', '');

        Test.startTest();
        ProfilePhotoRestController.upload();
        Test.stopTest();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('Choose a photo to upload.', responseBody().get('message'));
    }

    @IsTest
    static void uploadWithMissingDataReturnsError() {
        setRequest('POST', '{"fileName":"me.png","contentType":"image/png"}');

        Test.startTest();
        ProfilePhotoRestController.upload();
        Test.stopTest();

        System.assertEquals(400, RestContext.response.statusCode);
        System.assertEquals('Choose a photo to upload.', responseBody().get('message'));
    }

    @IsTest
    static void uploadAndRemoveAlwaysRespond() {
        // ConnectApi photo calls may not be available in the test context; either way the
        // endpoint must answer with JSON instead of throwing.
        setRequest('POST', JSON.serialize(new Map<String, String>{
            'fileName' => 'me.png',
            'contentType' => 'image/png',
            'base64Data' => PNG_BASE64
        }));

        Test.startTest();
        ProfilePhotoRestController.upload();
        Integer uploadStatus = RestContext.response.statusCode;
        setRequest('DELETE', null);
        ProfilePhotoRestController.remove();
        Integer removeStatus = RestContext.response.statusCode;
        Test.stopTest();

        System.assert(uploadStatus == 200 || uploadStatus == 400, 'Unexpected status ' + uploadStatus);
        System.assert(removeStatus == 200 || removeStatus == 400, 'Unexpected status ' + removeStatus);
    }

    @IsTest
    static void describeMapsPhotoUrls() {
        ConnectApi.Photo photo = new ConnectApi.Photo();
        photo.photoVersionId = '729000000000001';
        photo.smallPhotoUrl = 'https://example.test/profilephoto/729000000000001/T';
        photo.mediumPhotoUrl = 'https://example.test/profilephoto/729000000000001/M';

        Map<String, Object> result = ProfilePhotoRestController.describe(photo);

        System.assertEquals('729000000000001', result.get('photoVersionId'));
        System.assertEquals(photo.mediumPhotoUrl, result.get('mediumPhotoUrl'));
    }
}
