import React, { useState, useEffect, useRef } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Animated, Pressable } from 'react-native';
import { NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { RouteProp } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeScreen } from '../screens/HomeScreen';
import { DungeonSelectScreen } from '../screens/DungeonSelectScreen';
import { ExplorationScreen } from '../screens/ExplorationScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { CharacterScreen } from '../screens/CharacterScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { UpgradeScreen } from '../screens/UpgradeScreen';
import { GachaScreen } from '../screens/GachaScreen';
import { ArtifactScreen } from '../screens/ArtifactScreen';
import { AchievementScreen } from '../screens/AchievementScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { useGameStore } from '../store/gameStore';
import { Colors } from '../constants/theme';

// ─── Param lists ──────────────────────────────────────────────────────────────

export type ExploreStackParamList = { DungeonSelect: undefined };

export type TabParamList = {
  Home:    undefined;
  Explore: NavigatorScreenParams<ExploreStackParamList>;
  Gear:    { subTab?: string } | undefined;
  Train:   { subTab?: string } | undefined;
  Library: { subTab?: string } | undefined;
};

export type RootStackParamList = {
  MainTabs:    NavigatorScreenParams<TabParamList> | undefined;
  Exploration: undefined;
  Settings:    undefined;
};

// ─── Navigators ───────────────────────────────────────────────────────────────

const RootStack    = createStackNavigator<RootStackParamList>();
const Tab          = createBottomTabNavigator<TabParamList>();
const ExploreStack = createStackNavigator<ExploreStackParamList>();

// ─── Shared stack header options ──────────────────────────────────────────────

const stackScreenOptions = {
  headerStyle: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  } as any,
  headerTintColor: Colors.textPrimary,
  headerTitleStyle: {
    fontWeight: 'bold' as const,
    color: Colors.textPrimary,
    letterSpacing: 1,
  },
  headerBackTitleVisible: false,
  headerBackTitle: '',
  headerBackImage: () => (
    <MaterialCommunityIcons
      name="arrow-left"
      size={24}
      color={Colors.gold}
      style={{ marginLeft: 12 }}
    />
  ),
  cardStyle: { backgroundColor: Colors.background },
};

// ─── Hub sub-menu tab definitions (used by popup) ────────────────────────────

interface SegTab { key: string; icon: string; label: string }

const GEAR_TABS: SegTab[] = [
  { key: 'Inventory', icon: 'bag-personal',  label: '倉庫' },
  { key: 'Character', icon: 'shield-account', label: 'キャラ' },
];

const TRAIN_TABS: SegTab[] = [
  { key: 'Shop',    icon: 'bottle-tonic-plus-outline', label: 'ショップ' },
  { key: 'Upgrade', icon: 'arm-flex',                  label: '訓練所' },
  { key: 'Gacha',   icon: 'diamond-stone',             label: 'ガチャ' },
];

const LIBRARY_TABS: SegTab[] = [
  { key: 'Artifacts',    icon: 'star-shooting-outline', label: 'アーティファクト図鑑' },
  { key: 'Achievements', icon: 'trophy-outline',         label: '実績' },
];

// ─── Hub screens ──────────────────────────────────────────────────────────────

const GearHub: React.FC<{ route: RouteProp<TabParamList, 'Gear'> }> = ({ route }) => {
  const tab = route.params?.subTab ?? 'Inventory';
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: top }}>
      {tab === 'Inventory' ? <InventoryScreen /> : <CharacterScreen />}
    </View>
  );
};

const TrainHub: React.FC<{ route: RouteProp<TabParamList, 'Train'> }> = ({ route }) => {
  const tab = route.params?.subTab ?? 'Shop';
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: top }}>
      {tab === 'Shop'    && <ShopScreen />}
      {tab === 'Upgrade' && <UpgradeScreen />}
      {tab === 'Gacha'   && <GachaScreen />}
    </View>
  );
};

const LibraryHub: React.FC<{ route: RouteProp<TabParamList, 'Library'> }> = ({ route }) => {
  const tab = route.params?.subTab ?? 'Artifacts';
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: Colors.background, paddingTop: top }}>
      {tab === 'Artifacts' ? <ArtifactScreen /> : <AchievementScreen />}
    </View>
  );
};

// ─── Explore navigator ────────────────────────────────────────────────────────

const ExploreNavigator: React.FC = () => (
  <ExploreStack.Navigator screenOptions={stackScreenOptions}>
    <ExploreStack.Screen
      name="DungeonSelect"
      component={DungeonSelectScreen}
      options={{ title: 'ダンジョン選択' }}
    />
  </ExploreStack.Navigator>
);

// ─── Custom bottom tab bar with sub-menu popup ────────────────────────────────

const SUB_MENUS: Partial<Record<keyof TabParamList, SegTab[]>> = {
  Gear:    GEAR_TABS,
  Train:   TRAIN_TABS,
  Library: LIBRARY_TABS,
};

const TAB_BAR_HEIGHT = 56;

const TAB_META: Record<string, { label: string; icon: string }> = {
  Home:    { label: 'ホーム', icon: 'home-variant' },
  Explore: { label: '探索',   icon: 'sword-cross' },
  Gear:    { label: '装備',   icon: 'shield-account' },
  Train:   { label: '育成',   icon: 'arm-flex' },
  Library: { label: '図鑑',   icon: 'book-open-variant' },
};

// ─── アニメーション付きタブアイテム ──────────────────────────
const TabItemBtn: React.FC<{
  meta: { label: string; icon: string };
  color: string;
  isFocused: boolean;
  showDot: boolean;
  dotPulse: Animated.Value;
  onPress: () => void;
}> = ({ meta, color, isFocused, showDot, dotPulse, onPress }) => {
  const pressScale  = useRef(new Animated.Value(1)).current;
  const iconBounce  = useRef(new Animated.Value(1)).current;
  const prevFocused = useRef(isFocused);

  useEffect(() => {
    if (isFocused && !prevFocused.current) {
      Animated.sequence([
        Animated.spring(iconBounce, { toValue: 1.28, useNativeDriver: true, tension: 600, friction: 4 }),
        Animated.spring(iconBounce, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }),
      ]).start();
    }
    prevFocused.current = isFocused;
  }, [isFocused]);

  const onPressIn  = () => Animated.spring(pressScale, { toValue: 0.80, useNativeDriver: true, tension: 500, friction: 5 }).start();
  const onPressOut = () => Animated.spring(pressScale, { toValue: 1,    useNativeDriver: true, tension: 300, friction: 8 }).start();

  return (
    <TouchableOpacity
      style={tbStyles.tabItem}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      activeOpacity={1}
    >
      <Animated.View style={[tbStyles.iconWrap, { transform: [{ scale: Animated.multiply(pressScale, iconBounce) }] }]}>
        <MaterialCommunityIcons name={meta.icon as any} size={22} color={color} />
        {showDot && <Animated.View style={[tbStyles.dot, { opacity: dotPulse }]} />}
      </Animated.View>
      <Animated.Text style={[tbStyles.label, { color, transform: [{ scale: pressScale }] }]}>
        {meta.label}
      </Animated.Text>
    </TouchableOpacity>
  );
};

const CustomTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  const [openPopup,    setOpenPopup]    = useState<string | null>(null);
  const [popupContent, setPopupContent] = useState<string | null>(null);
  const { bottom } = useSafeAreaInsets();
  const isExpeditionActive = useGameStore(s => s.expedition?.isActive ?? false);

  const popupSlide   = useRef(new Animated.Value(18)).current;
  const popupOpacity = useRef(new Animated.Value(0)).current;
  const popupScale   = useRef(new Animated.Value(0.90)).current;
  const dotPulse     = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(dotPulse, { toValue: 0.2, duration: 550, useNativeDriver: true }),
      Animated.timing(dotPulse, { toValue: 1,   duration: 550, useNativeDriver: true }),
    ]));
    if (isExpeditionActive) loop.start();
    else { loop.stop(); dotPulse.setValue(1); }
    return () => loop.stop();
  }, [isExpeditionActive]);

  const showPopup = (name: string) => {
    setPopupContent(name);
    setOpenPopup(name);
    popupSlide.setValue(18);
    popupScale.setValue(0.90);
    popupOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(popupSlide,   { toValue: 0, useNativeDriver: true, tension: 220, friction: 14 }),
      Animated.timing(popupOpacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.spring(popupScale,   { toValue: 1, useNativeDriver: true, tension: 220, friction: 14 }),
    ]).start();
  };

  const hidePopup = () => {
    setOpenPopup(null);
    Animated.parallel([
      Animated.spring(popupSlide,   { toValue: 14,  useNativeDriver: true, tension: 300, friction: 10 }),
      Animated.timing(popupOpacity, { toValue: 0,   duration: 130, useNativeDriver: true }),
      Animated.spring(popupScale,   { toValue: 0.90, useNativeDriver: true, tension: 300, friction: 10 }),
    ]).start(() => setPopupContent(null));
  };

  const currentPopupItems = popupContent ? SUB_MENUS[popupContent as keyof TabParamList] : null;

  return (
    <>
      {openPopup && <Pressable style={StyleSheet.absoluteFill} onPress={hidePopup} />}

      {popupContent && currentPopupItems && (
        <Animated.View style={[tbStyles.popup, {
          bottom: TAB_BAR_HEIGHT + bottom + 10,
          opacity: popupOpacity,
          transform: [{ translateY: popupSlide }, { scale: popupScale }],
        }]}>
          {currentPopupItems.map((item, idx) => (
            <TouchableOpacity
              key={item.key}
              style={[tbStyles.popupItem, idx < currentPopupItems.length - 1 && tbStyles.popupItemBorder]}
              onPress={() => {
                (navigation as any).navigate(popupContent, { subTab: item.key });
                hidePopup();
              }}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name={item.icon as any} size={20} color={Colors.accent} />
              <Text style={tbStyles.popupItemText}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </Animated.View>
      )}

      <View style={[tbStyles.bar, { paddingBottom: bottom, height: TAB_BAR_HEIGHT + bottom }]}>
        {state.routes.map((route, index) => {
          const meta = TAB_META[route.name];
          const isFocused   = state.index === index;
          const hasSubMenu  = !!SUB_MENUS[route.name as keyof TabParamList];
          const isPopupOpen = openPopup === route.name;
          const color   = isFocused || isPopupOpen ? Colors.accent : Colors.textMuted;
          const showDot = route.name === 'Explore' && isExpeditionActive;

          const onPress = () => {
            if (hasSubMenu) {
              if (openPopup === route.name) hidePopup();
              else showPopup(route.name);
            } else {
              if (openPopup) hidePopup();
              if (!isFocused) (navigation as any).navigate(route.name);
            }
          };

          return (
            <TabItemBtn
              key={route.key}
              meta={meta}
              color={color}
              isFocused={isFocused || isPopupOpen}
              showDot={showDot}
              dotPulse={dotPulse}
              onPress={onPress}
            />
          );
        })}
      </View>
    </>
  );
};

const tbStyles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderTopWidth: 1.5,
    borderTopColor: Colors.border,
    paddingTop: 4,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: 6,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.danger,
    borderWidth: 1,
    borderColor: Colors.surface,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: 2,
  },

  // ポップアップ
  popup: {
    position: 'absolute',
    left: 20,
    right: 20,
    backgroundColor: Colors.surfaceElevated,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 12,
    zIndex: 100,
  },
  popupItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  popupItemBorder: {
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  popupItemText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
});

// ─── Bottom tab navigator ─────────────────────────────────────────────────────

const MainTabs: React.FC = () => (
  <Tab.Navigator
    tabBar={props => <CustomTabBar {...props} />}
    screenOptions={{ headerShown: false }}
  >
    <Tab.Screen name="Home"    component={HomeScreen} />
    <Tab.Screen name="Explore" component={ExploreNavigator} />
    <Tab.Screen name="Gear"    component={GearHub as any} />
    <Tab.Screen name="Train"   component={TrainHub as any} />
    <Tab.Screen name="Library" component={LibraryHub as any} />
  </Tab.Navigator>
);

// ─── Root navigator ───────────────────────────────────────────────────────────

export const AppNavigator: React.FC = () => (
  <NavigationContainer>
    <RootStack.Navigator screenOptions={{ headerShown: false, cardStyle: { backgroundColor: Colors.background } }}>
      <RootStack.Screen name="MainTabs"    component={MainTabs} />
      <RootStack.Screen name="Exploration" component={ExplorationScreen} />
      <RootStack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ headerShown: true, title: 'スピード設定', ...stackScreenOptions }}
      />
    </RootStack.Navigator>
  </NavigationContainer>
);
