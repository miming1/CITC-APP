import { MaterialIcons } from "@expo/vector-icons";
import {
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { useColorScheme } from "@/hooks/use-color-scheme";

const { height: SCREEN_H } = Dimensions.get("window");

interface Props {
  visible: boolean;
  onClose: () => void;
}

const GOLD = "#EBA937";
const NAVY_DEEP = "#0D1354";

const PALETTE = {
  light: {
    card: "#FFFFFF",
    border: "#E2E8F0",
    text: NAVY_DEEP,
    body: "#4A5170",
    divider: "#E2E8F0",
    iconBg: "#FFF4DC",
    overlay: "rgba(13,19,84,0.55)",
  },
  dark: {
    card: "#121536",
    border: "rgba(255,255,255,0.14)",
    text: "#FFFFFF",
    body: "#B8BCD9",
    divider: "rgba(255,255,255,0.12)",
    iconBg: "rgba(235,169,55,0.16)",
    overlay: "rgba(0,0,0,0.6)",
  },
};

const TERMS = [
  {
    title: "Section 1. Acceptance of Terms",
    body:
      "These Terms and Conditions govern the access to and use of the College of Information Technology and Computing Academic Procedure Portal (CITC-APP). By creating an account or using the Application, the User acknowledges having read, understood, and agreed to be bound by these Terms. A User who does not agree to these Terms shall refrain from using the Application.",
  },
  {
    title: "Section 2. Eligibility and Authorized Use",
    body:
      "The Application is intended exclusively for students, faculty members, and authorized personnel of the College of Information Technology and Computing, University of Science and Technology of Southern Philippines – Cagayan de Oro (USTP-CDO). Use of the Application is limited to the viewing of academic procedures and the tracking of document submissions.",
  },
  {
    title: "Section 3. Account Responsibility",
    body:
      "The User is responsible for maintaining the confidentiality of his or her account credentials and for all activities conducted under the account. Any unauthorized access or suspected breach of security shall be reported immediately to the CITC administration. Credentials shall not be shared with any other person.",
  },
  {
    title: "Section 4. Data Privacy",
    body:
      "The Application collects and processes personal information, including the User’s student identification number, name, program, year level, and email address, solely for authentication, communication, and the administration of academic procedures. All personal data is processed in accordance with Republic Act No. 10173, otherwise known as the Data Privacy Act of 2012, its Implementing Rules and Regulations, and the issuances of the National Privacy Commission.",
  },
  {
    title: "Section 5. Rights of the Data Subject",
    body:
      "In accordance with the Data Privacy Act of 2012, the User, as a data subject, has the right to be informed, to access, to object, to rectify or correct inaccurate personal data, to request the erasure or blocking of data under the conditions provided by law, and to lodge a complaint with the National Privacy Commission. Requests relating to these rights may be directed to the CITC administration office.",
  },
  {
    title: "Section 6. Disclosure of Information",
    body:
      "Personal data shall not be disclosed to third parties outside the internal systems of USTP-CDO, except when required by law, regulation, or lawful order of a competent authority, or when necessary to carry out the academic procedures requested by the User.",
  },
  {
    title: "Section 7. Acceptable Use",
    body:
      "The User shall not attempt to gain unauthorized access to any account, system, or data; interfere with the normal operation of the Application; submit false or misleading information; or use the Application for any purpose that is unlawful or contrary to university policy.",
  },
  {
    title: "Section 8. Document Submissions",
    body:
      "The User is solely responsible for the accuracy, completeness, and authenticity of all information and documents submitted through the Application. The submission of falsified or misleading documents may subject the User to disciplinary action in accordance with the USTP-CDO Student Handbook and applicable regulations.",
  },
  {
    title: "Section 9. Limitation of Liability",
    body:
      "While reasonable efforts are made to ensure that the information in the Application is accurate and current, official requirements remain subject to confirmation by the concerned university office. To the extent permitted by law, CITC and USTP-CDO shall not be liable for any loss arising from the User’s failure to safeguard account credentials or from reliance on information without verification from the proper office.",
  },
  {
    title: "Section 10. Amendments",
    body:
      "CITC reserves the right to amend these Terms at any time. Continued use of the Application after any amendment constitutes acceptance of the revised Terms.",
  },
  {
    title: "Section 11. Contact Information",
    body:
      "Inquiries regarding these Terms and the processing of personal data may be addressed to the CITC administration office, USTP-CDO.",
  },
];

const hideScrollbar =
  Platform.OS === "web"
    ? ({ scrollbarWidth: "none", msOverflowStyle: "none" } as any)
    : {};

export default function TermsModal({ visible, onClose }: Props) {
  const scheme = useColorScheme() === "dark" ? "dark" : "light";
  const c = PALETTE[scheme];
  const s = createStyles(c);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.overlay} onPress={onClose}>
        <Pressable style={s.card} onPress={() => {}}>
          {/* Header */}
          <View style={s.header}>
            <View style={s.iconBox}>
              <MaterialIcons name="description" size={18} color={GOLD} />
            </View>

            <View style={s.headerText}>
              <Text style={s.title}>Terms &amp; Conditions</Text>
              <Text style={s.subtitle}>CITC Academic Procedure Portal</Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={s.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialIcons name="close" size={18} color={c.body} />
            </TouchableOpacity>
          </View>

          <View style={s.divider} />

          <ScrollView
            style={[s.scrollArea, hideScrollbar]}
            contentContainerStyle={s.scrollContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
          >
            {TERMS.map((item) => (
              <View key={item.title}>
                <Text style={s.section}>{item.title}</Text>
                <Text style={s.body}>{item.body}</Text>
              </View>
            ))}
          </ScrollView>

          <TouchableOpacity style={s.button} onPress={onClose} activeOpacity={0.88}>
            <Text style={s.buttonText}>I Understand</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const createStyles = (c: typeof PALETTE.light) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 20,
    },
    card: {
      width: "100%",
      maxWidth: 440,
      maxHeight: Platform.OS === "web" ? ("80%" as any) : SCREEN_H * 0.78,
      backgroundColor: c.card,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: c.border,
      padding: 18,
      elevation: 10,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.22,
      shadowRadius: 18,
    },

    header: {
      flexDirection: "row",
      alignItems: "center",
    },
    iconBox: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: c.iconBg,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    headerText: { flex: 1 },
    title: {
      fontSize: 15,
      fontWeight: "800",
      color: c.text,
    },
    subtitle: {
      fontSize: 11,
      color: c.body,
      marginTop: 1,
    },
    closeBtn: {
      width: 26,
      height: 26,
      alignItems: "center",
      justifyContent: "center",
    },

    divider: {
      height: 1,
      backgroundColor: c.divider,
      marginTop: 12,
      marginBottom: 4,
    },

    scrollArea: {
      flexGrow: 0,
      flexShrink: 1,
      maxHeight: SCREEN_H * 0.5,
    },
    scrollContent: {
      paddingVertical: 4,
    },

    section: {
      fontSize: 12.5,
      fontWeight: "700",
      color: c.text,
      marginTop: 12,
      marginBottom: 3,
    },
    body: {
      fontSize: 11.5,
      lineHeight: 17,
      color: c.body,
      textAlign: "justify",
    },

    button: {
      backgroundColor: GOLD,
      borderRadius: 10,
      minHeight: 40,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 14,
    },
    buttonText: {
      color: NAVY_DEEP,
      fontSize: 13,
      fontWeight: "800",
    },
  });