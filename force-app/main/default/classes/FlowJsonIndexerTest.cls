/**
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 * Class Name      : FlowJsonIndexerTest
 * Author          : Hardik Sharma
 * Created Date    : Aug 27, 2026
 * Last Modified By: Hardik Sharma
 * Last Modified On: Aug 27, 2026
 * Description     : This class implements for......
 *  
 * Change History  :
 *  Date          │   Author     │   Change
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 *  Aug 27, 2026  │ Hardik Sharma   │ Initial version
 * ――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――――
 */

@IsTest
private class FlowJsonIndexerTest {

    @IsTest
    static void testValidObjectIndex() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString =
            '[' +
                '{"name":"Lead A","score":80},' +
                '{"name":"Lead B","score":95}' +
            ']';

        input.targetIndex = 1;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            1,
            results.size(),
            'One output should be returned'
        );

        Map<String, Object> parsed =
            (Map<String, Object>) JSON.deserializeUntyped(results[0]);

        System.assertEquals(
            'Lead B',
            (String) parsed.get('name')
        );

        System.assertEquals(
            95,
            Decimal.valueOf(String.valueOf(parsed.get('score')))
        );
    }


    @IsTest
    static void testFirstIndex() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString =
            '["First","Second","Third"]';

        input.targetIndex = 0;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            '"First"',
            results[0],
            'Index 0 should return the first array element'
        );
    }


    @IsTest
    static void testPrimitiveNumberIndex() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString = '[10,20,30]';
        input.targetIndex = 2;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            '30',
            results[0],
            'Third element should be returned'
        );
    }


    @IsTest
    static void testIndexOutOfBounds() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString = '["A","B"]';
        input.targetIndex = 5;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            null,
            results[0],
            'Out-of-range index should return null'
        );
    }


    @IsTest
    static void testNegativeIndex() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString = '["A","B"]';
        input.targetIndex = -1;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            null,
            results[0],
            'Negative index should return null'
        );
    }


    @IsTest
    static void testInvalidJson() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString = 'this is invalid json';
        input.targetIndex = 0;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            1,
            results.size()
        );

        System.assert(
            results[0].startsWith('Error:'),
            'Invalid JSON should return an Error message'
        );
    }


    @IsTest
    static void testEmptyArray() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString = '[]';
        input.targetIndex = 0;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assertEquals(
            null,
            results[0],
            'Empty array should return null'
        );
    }


    @IsTest
    static void testMultipleInputs() {

        FlowJsonIndexer.FlowInput input1 =
            new FlowJsonIndexer.FlowInput();

        input1.jsonString =
            '[{"id":1},{"id":2}]';

        input1.targetIndex = 0;


        FlowJsonIndexer.FlowInput input2 =
            new FlowJsonIndexer.FlowInput();

        input2.jsonString =
            '["A","B","C"]';

        input2.targetIndex = 2;


        FlowJsonIndexer.FlowInput input3 =
            new FlowJsonIndexer.FlowInput();

        input3.jsonString =
            '["Only"]';

        input3.targetIndex = 10;


        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{
                    input1,
                    input2,
                    input3
                }
            );

        Test.stopTest();


        System.assertEquals(
            3,
            results.size(),
            'One result should be returned per Flow input'
        );


        Map<String, Object> firstResult =
            (Map<String, Object>) JSON.deserializeUntyped(
                results[0]
            );

        System.assertEquals(
            1,
            Decimal.valueOf(
                String.valueOf(firstResult.get('id'))
            )
        );


        System.assertEquals(
            '"C"',
            results[1]
        );


        System.assertEquals(
            null,
            results[2]
        );
    }


    @IsTest
    static void testNestedObject() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString =
            '[' +
                '{' +
                    '"name":"Lead A",' +
                    '"details":{' +
                        '"country":"India",' +
                        '"score":90' +
                    '}' +
                '}' +
            ']';

        input.targetIndex = 0;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();


        Map<String, Object> parsed =
            (Map<String, Object>) JSON.deserializeUntyped(
                results[0]
            );

        System.assertEquals(
            'Lead A',
            parsed.get('name')
        );


        Map<String, Object> details =
            (Map<String, Object>) parsed.get('details');


        System.assertEquals(
            'India',
            details.get('country')
        );


        System.assertEquals(
            90,
            Decimal.valueOf(
                String.valueOf(details.get('score'))
            )
        );
    }


    @IsTest
    static void testJsonIsNotArray() {

        FlowJsonIndexer.FlowInput input =
            new FlowJsonIndexer.FlowInput();

        input.jsonString =
            '{"name":"Not an array"}';

        input.targetIndex = 0;

        Test.startTest();

        List<String> results =
            FlowJsonIndexer.getElementByIndex(
                new List<FlowJsonIndexer.FlowInput>{ input }
            );

        Test.stopTest();

        System.assert(
            results[0].startsWith('Error:'),
            'A JSON object instead of an array should return an error'
        );
    }
}