import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from "react-native";

import { Colors, Fonts } from "@/constants/theme";


type FAQ = {
  question: string;
  answer?: string;
};


type FAQModalProps = {
  visible: boolean;
  onClose: () => void;
  onSave: (procedureId: number, data: FAQ) => void;
  initialData?: FAQ | null;
  procedureId: number;

  onRequestAuth?: (data: FAQ) => void;
};



export default function FAQModal({
  visible,
  onClose,
  onSave,
  initialData,
  procedureId,
  onRequestAuth
}: FAQModalProps) {


  const colorScheme = useColorScheme() ?? "light";
  const colors = Colors[colorScheme];


  const [question,setQuestion] = useState("");
  const [answer,setAnswer] = useState("");

  const accent = colors.tint2 ?? colors.tint;
  const [focused,setFocused] = useState<string | null>(null);

  const fieldStyle = (id: string): any => [
    styles.input,
    {
      color: colors.text,
      borderColor: focused === id ? accent : colors.border,
      backgroundColor: colorScheme === "dark" ? "#1E293B" : "#F8FAFC",
      outlineStyle: "none",
    },
  ];



  useEffect(()=>{

    if(initialData){

      setQuestion(initialData.question ?? "");
      setAnswer(initialData.answer ?? "");

    }
    else{

      setQuestion("");
      setAnswer("");

    }

  },[initialData,visible]);

  const handleSave = () => {
  if (!question.trim())
    return;

  const faqData = {
    question: question.trim(),
    answer: answer.trim(),
  };

  if (onRequestAuth) {
    onRequestAuth(faqData);
    return;
  }

  onSave(
    procedureId,
    faqData
  );

  setQuestion("");
  setAnswer("");

};

  return (

    <Modal

      visible={visible}

      transparent

      animationType="fade"

      onRequestClose={onClose}

    >


      <KeyboardAvoidingView

        style={styles.overlay}

        behavior={
          Platform.OS === "ios"
            ? "padding"
            : undefined
        }

      >


        <View

          style={[
            styles.container,
            {
              backgroundColor:colors.background,
              borderColor:colors.border,
            }
          ]}

        >



          {/* HEADER */}

          <View style={styles.header}>


            <View

              style={[
                styles.iconBox,
                {
                  backgroundColor:
                    colorScheme==="dark"
                    ? "#3A2C12"
                    : "#FEF3C7"
                }
              ]}

            >

              <MaterialIcons

                name="help-outline"

                size={22}

                color={accent}

              />


            </View>




            <View style={styles.headerText}>


              <Text

                style={[
                  styles.title,
                  {
                    color:colors.text,
                    fontFamily:Fonts.rounded,
                  }
                ]}

              >

                {initialData
                  ? "Edit FAQ"
                  : "Add FAQ"
                }

              </Text>



              <Text

                style={[
                  styles.subtitle,
                  {
                    color:colors.icon
                  }
                ]}

              >

                Add frequently asked questions for this category.

              </Text>


            </View>




            <TouchableOpacity

              onPress={onClose}

            >

              <MaterialIcons

                name="close"

                size={24}

                color={colors.icon}

              />

            </TouchableOpacity>



          </View>





          <ScrollView

            showsVerticalScrollIndicator={false}

          >




          <Text style={[styles.label,{color:accent}]}>QUESTION</Text>



          <TextInput

            value={question}

            onChangeText={setQuestion}

            placeholder="Enter question..."

            placeholderTextColor={colors.icon}

            multiline

            onFocus={()=>setFocused("q")}
            onBlur={()=>setFocused(null)}
            style={fieldStyle("q")}

          />





          <Text style={[styles.label,{color:accent}]}>ANSWER</Text>




          <TextInput

            value={answer}

            onChangeText={setAnswer}

            placeholder="Enter answer..."

            placeholderTextColor={colors.icon}

            multiline

            onFocus={()=>setFocused("a")}
            onBlur={()=>setFocused(null)}
            style={[...fieldStyle("a"), {minHeight:96}]}

          />




          </ScrollView>





          <View style={styles.actions}>


            <TouchableOpacity

              style={[
                styles.cancel,
                {
                  borderColor:colors.border
                }
              ]}

              onPress={onClose}

            >

              <MaterialIcons name="close" size={16} color={colors.text} />

              <Text

                style={{
                  color:colors.text,
                  fontWeight:"700",
                  fontSize:13,
                }}

              >

                Cancel

              </Text>

            </TouchableOpacity>



            <TouchableOpacity

              style={[
                styles.save,
                {
                  backgroundColor:accent
                }
              ]}

              onPress={handleSave}

            >

              <MaterialIcons name="check" size={16} color="#111827" />

              <Text style={styles.saveText}>

                Save FAQ

              </Text>

            </TouchableOpacity>



          </View>




        </View>


      </KeyboardAvoidingView>


    </Modal>

  );

}




const styles = StyleSheet.create({

  overlay:{
    flex:1,
    backgroundColor:"rgba(0,0,0,0.45)",
    justifyContent:"center",
    alignItems:"center",
    padding:24,
  },


  container:{
    width:"100%",
    maxWidth:460,
    borderRadius:16,
    borderWidth:1,
    padding:18,
    elevation:12,
  },


  header:{
    flexDirection:"row",
    alignItems:"center",
    marginBottom:12,
  },


  iconBox:{
    width:40,
    height:40,
    borderRadius:12,
    justifyContent:"center",
    alignItems:"center",
    marginRight:12,
  },


  headerText:{
    flex:1,
  },


  title:{
    fontSize:18,
    fontWeight:"700",
  },


  subtitle:{
    fontSize:12,
    marginTop:2,
  },


  label:{
    fontSize:11,
    fontWeight:"800",
    letterSpacing:0.8,
    marginBottom:6,
    marginTop:10,
  },


  input:{
    borderWidth:1,
    borderRadius:8,
    paddingVertical:8,
    paddingHorizontal:10,
    minHeight:56,
    fontSize:14,
    textAlignVertical:"top",
  },


  actions:{
    flexDirection:"row",
    justifyContent:"flex-end",
    gap:10,
    marginTop:16,
  },


  cancel:{
    flexDirection:"row",
    alignItems:"center",
    gap:6,
    borderWidth:1,
    borderRadius:8,
    paddingHorizontal:14,
    paddingVertical:8,
  },


  save:{
    flexDirection:"row",
    alignItems:"center",
    gap:6,
    borderRadius:8,
    paddingHorizontal:16,
    paddingVertical:8,
  },


  saveText:{
    color:"#111827",
    fontWeight:"700",
    fontSize:13,
  },

});