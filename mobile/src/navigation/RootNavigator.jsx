/**
 * The whole screen tree. Route names here are the ones src/lib/router.js maps
 * paths onto, so a change in one needs the matching change in the other.
 *
 *   Start                      decides where a fresh launch goes
 *   Auth  (stack)              phone -> verify -> register
 *   Main  (tabs)               grid | pings | circles | myspace, each its own stack
 *   DesignPreview              dev-only component gallery
 */
import { useEffect, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Redirect, usePathname } from '@/lib/router';
import { useAuth } from '@/lib/auth';
import { ProfileProvider } from '@/lib/profile';
import { PingsProvider, usePings } from '@/lib/pings';
import { CirclesProvider, useCircles } from '@/lib/circles';
import { useTheme } from '@/theme/theme';
import { FloatingNavigation } from '@/components/FloatingNavigation';

import DesignPreviewScreen from '@/screens/DesignPreviewScreen';
import PhoneScreen from '@/screens/auth/PhoneScreen';
import VerifyScreen from '@/screens/auth/VerifyScreen';
import RegisterScreen from '@/screens/auth/RegisterScreen';
import { SetupGate } from '@/screens/onboarding/SetupGate';
import LikesScreen from '@/screens/grid/LikesScreen';
import GridScreen from '@/screens/grid/GridScreen';
import PersonScreen from '@/screens/grid/PersonScreen';
import PingsScreen from '@/screens/pings/PingsScreen';
import PingScreen from '@/screens/pings/PingScreen';
import CirclesScreen from '@/screens/circles/CirclesScreen';
import CreateCircleScreen from '@/screens/circles/CreateCircleScreen';
import JoinCodeScreen from '@/screens/circles/JoinCodeScreen';
import CircleScreen from '@/screens/circles/CircleScreen';
import CircleChatScreen from '@/screens/circles/CircleChatScreen';
import CircleMembersScreen from '@/screens/circles/CircleMembersScreen';
import CircleSettingsScreen from '@/screens/circles/CircleSettingsScreen';
import PostScreen from '@/screens/circles/PostScreen';
import MyspaceScreen from '@/screens/myspace/MyspaceScreen';
import EditProfileScreen from '@/screens/myspace/EditProfileScreen';
import PhotosScreen, { AestheticsScreen } from '@/screens/myspace/PhotosScreen';
import VerificationScreen from '@/screens/myspace/VerificationScreen';
import BlockedScreen from '@/screens/myspace/BlockedScreen';
import QrScreen from '@/screens/myspace/QrScreen';
import ViewersScreen from '@/screens/myspace/ViewersScreen';
import DeleteAccountScreen from '@/screens/myspace/DeleteAccountScreen';

const RootStack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const GridStack = createNativeStackNavigator();
const PingsStack = createNativeStackNavigator();
const CirclesStack = createNativeStackNavigator();
const CircleStack = createNativeStackNavigator();
const MyspaceStack = createNativeStackNavigator();

function useStackOptions(extra) {
  const { colors } = useTheme();
  return {
    headerShown: false,
    contentStyle: { backgroundColor: colors.bg },
    // iOS-style slide on Android too (the previous screen eases left as the
    // new one arrives), with swipe-back from anywhere on iOS.
    animation: 'ios_from_right',
    animationDuration: 280,
    fullScreenGestureEnabled: true,
    ...extra,
  };
}

// Full-screen editors (edit profile, photos, create circle) rise from below.
const fromBottom = { animation: 'slide_from_bottom', animationDuration: 300 };
// Editorial lift transition for profile & post detail screens.
const cardLift = { animation: 'fade_from_bottom', animationDuration: 260 };

// ---- Start: where a fresh launch lands ------------------------------------
function StartScreen() {
  const { status } = useAuth();
  const { colors } = useTheme();
  // Session probe is a quick secure-storage read; keep the background colour
  // until it resolves so there is no white flash.
  if (status === 'loading') return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return <Redirect href={status === 'signedIn' ? '/grid' : '/phone'} />;
}

// ---- Auth ------------------------------------------------------------------
function AuthNavigator() {
  const screenOptions = useStackOptions({ gestureEnabled: true });
  return (
    <AuthStack.Navigator screenOptions={screenOptions}>
      <AuthStack.Screen name="phone" component={PhoneScreen} />
      <AuthStack.Screen name="verify" component={VerifyScreen} />
      <AuthStack.Screen name="register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
}

// ---- Tab stacks ------------------------------------------------------------
function GridNavigator() {
  const screenOptions = useStackOptions();
  return (
    <GridStack.Navigator screenOptions={screenOptions}>
      <GridStack.Screen name="grid/index" component={GridScreen} />
      <GridStack.Screen name="grid/[shortId]" component={PersonScreen} options={cardLift} />
      <GridStack.Screen name="grid/likes" component={LikesScreen} options={cardLift} />
    </GridStack.Navigator>
  );
}

function PingsNavigator() {
  const screenOptions = useStackOptions();
  return (
    <PingsStack.Navigator screenOptions={screenOptions}>
      <PingsStack.Screen name="pings/index" component={PingsScreen} />
      <PingsStack.Screen name="pings/[pingId]" component={PingScreen} />
    </PingsStack.Navigator>
  );
}

function CircleNavigator({ route }) {
  const screenOptions = useStackOptions();
  // Children read shortId from their own params; pass it down as the default.
  const shortId = route.params?.shortId;
  return (
    <CircleStack.Navigator screenOptions={screenOptions}>
      <CircleStack.Screen name="index" component={CircleScreen} initialParams={{ shortId }} />
      <CircleStack.Screen name="chat" component={CircleChatScreen} initialParams={{ shortId }} />
      <CircleStack.Screen name="members" component={CircleMembersScreen} initialParams={{ shortId }} />
      <CircleStack.Screen name="settings" component={CircleSettingsScreen} initialParams={{ shortId }} options={fromBottom} />
      <CircleStack.Screen name="post" component={PostScreen} initialParams={{ shortId }} options={cardLift} />
      <CircleStack.Screen name="person" component={PersonScreen} initialParams={{ shortId }} options={cardLift} />
    </CircleStack.Navigator>
  );
}

function CirclesNavigator() {
  const screenOptions = useStackOptions();
  return (
    <CirclesStack.Navigator screenOptions={screenOptions}>
      <CirclesStack.Screen name="circles/index" component={CirclesScreen} />
      <CirclesStack.Screen name="circles/create" component={CreateCircleScreen} options={fromBottom} />
      <CirclesStack.Screen name="circles/join" component={JoinCodeScreen} options={fromBottom} />
      <CirclesStack.Screen
        name="circles/[shortId]"
        component={CircleNavigator}
        // One stack per circle: opening a different circle pushes a new one.
        getId={({ params }) => params?.shortId}
      />
    </CirclesStack.Navigator>
  );
}

function MyspaceNavigator() {
  const screenOptions = useStackOptions();
  return (
    <MyspaceStack.Navigator screenOptions={screenOptions}>
      <MyspaceStack.Screen name="myspace/index" component={MyspaceScreen} />
      <MyspaceStack.Screen name="myspace/edit" component={EditProfileScreen} options={fromBottom} />
      <MyspaceStack.Screen name="myspace/photos" component={PhotosScreen} options={fromBottom} />
      <MyspaceStack.Screen name="myspace/aesthetics" component={AestheticsScreen} options={fromBottom} />
      <MyspaceStack.Screen name="myspace/qr" component={QrScreen} options={fromBottom} />
      <MyspaceStack.Screen name="myspace/viewers" component={ViewersScreen} />
      <MyspaceStack.Screen name="myspace/delete" component={DeleteAccountScreen} />
      <MyspaceStack.Screen name="myspace/verification" component={VerificationScreen} />
      <MyspaceStack.Screen name="myspace/blocked" component={BlockedScreen} />
    </MyspaceStack.Navigator>
  );
}

// ---- Main tabs with the floating navigation bar ----------------------------
function TabsNavigator() {
  const { colors } = useTheme();
  const [keyboardVisible, setKeyboardVisible] = useState(Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  // The bar shows only on a tab's first screen (/grid, /pings, ...), never on detail screens.
  const pathParts = usePathname().split('/').filter(Boolean);
  const showNavigation = pathParts.length === 1;
  const { badgeCount } = usePings();
  const { badgeCount: circleBadge } = useCircles();

  return (
    <Tabs.Navigator
      tabBar={({ state, navigation }) =>
        !showNavigation || keyboardVisible ? null : (
          <FloatingNavigation
            active={pathParts[0] ?? 'grid'}
            badges={{ pings: badgeCount, circles: circleBadge }}
            onNavigate={(name) => {
              const route = state.routes.find((r) => r.name === name);
              if (!route) return;
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!event.defaultPrevented) navigation.navigate(route.name, route.params);
            }}
          />
        )
      }
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        // Switching tabs cross-fades with a slight shift instead of cutting.
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="grid" component={GridNavigator} options={{ title: 'Grid' }} />
      <Tabs.Screen name="pings" component={PingsNavigator} options={{ title: 'Pings' }} />
      <Tabs.Screen name="circles" component={CirclesNavigator} options={{ title: 'Circles' }} />
      <Tabs.Screen name="myspace" component={MyspaceNavigator} options={{ title: 'Myspace' }} />
    </Tabs.Navigator>
  );
}

function MainScreen() {
  const { status } = useAuth();
  if (status === 'loading') return null;
  if (status === 'signedOut') return <Redirect href="/phone" />;
  return (
    <ProfileProvider>
      <PingsProvider>
        <CirclesProvider>
          <SetupGate>
            <TabsNavigator />
          </SetupGate>
        </CirclesProvider>
      </PingsProvider>
    </ProfileProvider>
  );
}

// ---- Root ------------------------------------------------------------------
export function RootNavigator() {
  const screenOptions = useStackOptions();
  return (
    <RootStack.Navigator screenOptions={screenOptions}>
      <RootStack.Screen name="Start" component={StartScreen} />
      <RootStack.Screen name="Auth" component={AuthNavigator} />
      <RootStack.Screen name="Main" component={MainScreen} />
      {__DEV__ && <RootStack.Screen name="DesignPreview" component={DesignPreviewScreen} />}
    </RootStack.Navigator>
  );
}
