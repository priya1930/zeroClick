public class FlowJsonIndexer {
    
    public class FlowInput {
        @InvocableVariable(required=true label='JSON String')
        public String jsonString;
        
        @InvocableVariable(required=true label='Target Index (0-based)')
        public Integer targetIndex;
    }

    @InvocableMethod(label='Get JSON Array Element by Index' category='JSON')
    public static List<String> getElementByIndex(List<FlowInput> inputs) {
        List<String> outputs = new List<String>();
        
        for (FlowInput input : inputs) {
            try {
                // Deserialize JSON into an untyped List of Objects
                List<Object> rawList = (List<Object>) JSON.deserializeUntyped(input.jsonString);
                
                if (input.targetIndex >= 0 && input.targetIndex < rawList.size()) {
                    // Serialize the specific object back to a string to return to Flow
                    outputs.add(JSON.serialize(rawList.get(input.targetIndex)));
                  
                } else {
                    outputs.add(null); // Index out of bounds
                }                 
            } catch(Exception e) {
                outputs.add('Error: ' + e.getMessage());
            }
        }
        return outputs;
    }
}   
/*
public static void Insert fieldsOfLead(){
    List<Lead> objLead = new List<Lead>();
    
    
}
} 

*/

/*public class FlowJsonIndexer {
    
    public class flowInput{
        
        @InvocableVariable (required = true label = 'JSON String')
        public String jsonString;
        
        @InvocableVariable (required = true label = 'Target Index (0-Index)')
        public Integer targetIndex;
    }
    
    @InvocableMethod(label='Get JSON element by Index' category = 'JSON')
    public Static List<String> getElementByIndex(List<FlowInput> inputs){
        List<String> outputs = new List<String>();
        
        for(flowInput input :inputs){
            List<Lead> rawList = List<Lead> JSON.deserializeUntyped(input.jsonString);
            
            if(input.targetIndex >=0 && input.targetIndex <rawList.size()){
                outputs.add(JSON.serialize(rawList.get(input.targetIndex)));
            }
            else{
                outputs.add(null); 
            }
        }
         return outputs;
    }

}  */